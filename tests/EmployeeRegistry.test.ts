import { describe, it, expect, beforeEach } from "vitest";
import {
  stringAsciiCV,
  stringUtf8CV,
  uintCV,
  bufferCV,
} from "@stacks/transactions";

const ERR_INVALID_GOV_ID = 100;
const ERR_INVALID_NAME = 101;
const ERR_INVALID_EMAIL = 102;
const ERR_INVALID_AGENCY = 103;
const ERR_INVALID_DOB = 104;
const ERR_INVALID_ROLE = 105;
const ERR_EMPLOYEE_ALREADY_REGISTERED = 106;
const ERR_EMPLOYEE_NOT_FOUND = 107;
const ERR_NOT_EMPLOYEE = 108;
const ERR_MAX_EMPLOYEES_EXCEEDED = 110;
const ERR_INVALID_VERIFICATION_STATUS = 111;
const ERR_INVALID_DOC_HASH = 112;
const ERR_INVALID_CLEARANCE = 113;
const ERR_INVALID_DEPARTMENT = 114;

interface Employee {
  govId: string;
  name: string;
  email: string;
  agency: string;
  dob: number;
  role: string;
  docHash: Buffer;
  clearance: string;
  department: string;
  verified: boolean;
  timestamp: number;
}

interface Update {
  updateName: string;
  updateEmail: string;
  updateRole: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class EmployeeRegistryMock {
  state: {
    nextEmployeeId: number;
    maxEmployees: number;
    authorityContract: string | null;
    employees: Map<number, Employee>;
    employeesByGovId: Map<string, number>;
    employeesByEmail: Map<string, number>;
    updates: Map<number, Update>;
  } = {
    nextEmployeeId: 0,
    maxEmployees: 10000,
    authorityContract: null,
    employees: new Map(),
    employeesByGovId: new Map(),
    employeesByEmail: new Map(),
    updates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextEmployeeId: 0,
      maxEmployees: 10000,
      authorityContract: null,
      employees: new Map(),
      employeesByGovId: new Map(),
      employeesByEmail: new Map(),
      updates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (this.state.authorityContract !== null)
      return { ok: false, value: false };
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxEmployees(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxEmployees = newMax;
    return { ok: true, value: true };
  }

  verifyRegistration(caller: string, govId: string): Result<boolean> {
    return { ok: true, value: true };
  }

  confirmVerification(empId: number): Result<boolean> {
    return { ok: true, value: true };
  }

  registerEmployee(
    govId: string,
    name: string,
    email: string,
    agency: string,
    dob: number,
    role: string,
    docHash: Buffer,
    clearance: string,
    department: string
  ): Result<number> {
    if (this.state.nextEmployeeId >= this.state.maxEmployees)
      return { ok: false, value: ERR_MAX_EMPLOYEES_EXCEEDED };
    if (!govId || govId.length > 20)
      return { ok: false, value: ERR_INVALID_GOV_ID };
    if (!name || name.length > 100)
      return { ok: false, value: ERR_INVALID_NAME };
    if (!email || email.length > 100)
      return { ok: false, value: ERR_INVALID_EMAIL };
    if (!agency || agency.length > 50)
      return { ok: false, value: ERR_INVALID_AGENCY };
    if (dob < 1900 || dob > 2025) return { ok: false, value: ERR_INVALID_DOB };
    if (!["analyst", "manager", "director", "clerk"].includes(role))
      return { ok: false, value: ERR_INVALID_ROLE };
    if (docHash.length !== 32)
      return { ok: false, value: ERR_INVALID_DOC_HASH };
    if (!["level1", "level2", "level3"].includes(clearance))
      return { ok: false, value: ERR_INVALID_CLEARANCE };
    if (!department || department.length > 50)
      return { ok: false, value: ERR_INVALID_DEPARTMENT };
    if (this.state.employeesByGovId.has(govId))
      return { ok: false, value: ERR_EMPLOYEE_ALREADY_REGISTERED };
    if (this.state.employeesByEmail.has(email))
      return { ok: false, value: ERR_EMPLOYEE_ALREADY_REGISTERED };
    if (this.state.authorityContract) {
      const authResult = this.verifyRegistration(this.caller, govId);
      if (!authResult.ok) return authResult;
    }
    const id = this.state.nextEmployeeId;
    const emp: Employee = {
      govId,
      name,
      email,
      agency,
      dob,
      role,
      docHash,
      clearance,
      department,
      verified: false,
      timestamp: this.blockHeight,
    };
    this.state.employees.set(id, emp);
    this.state.employeesByGovId.set(govId, id);
    this.state.employeesByEmail.set(email, id);
    this.state.nextEmployeeId++;
    return { ok: true, value: id };
  }

  getEmployee(id: number): Employee | null {
    return this.state.employees.get(id) || null;
  }

  getEmployeeByGovId(govId: string): Employee | null {
    const id = this.state.employeesByGovId.get(govId);
    return id !== undefined ? this.state.employees.get(id) || null : null;
  }

  getEmployeeByEmail(email: string): Employee | null {
    const id = this.state.employeesByEmail.get(email);
    return id !== undefined ? this.state.employees.get(id) || null : null;
  }

  isEmployeeRegistered(govId: string): boolean {
    return this.state.employeesByGovId.has(govId);
  }

  isEmployeeVerified(govId: string): boolean {
    const id = this.state.employeesByGovId.get(govId);
    if (id === undefined) return false;
    const emp = this.state.employees.get(id);
    return emp ? emp.verified : false;
  }

  verifyEmployee(empId: number): Result<boolean> {
    const emp = this.state.employees.get(empId);
    if (!emp) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    const authResult = this.confirmVerification(empId);
    if (!authResult.ok) return authResult;
    emp.verified = true;
    emp.timestamp = this.blockHeight;
    this.state.employees.set(empId, emp);
    return { ok: true, value: true };
  }

  updateEmployee(
    empId: number,
    updateName: string,
    updateEmail: string,
    updateRole: string
  ): Result<boolean> {
    const emp = this.state.employees.get(empId);
    if (!emp) return { ok: false, value: false };
    if (this.caller !== emp.govId) return { ok: false, value: false };
    if (!updateName || updateName.length > 100)
      return { ok: false, value: false };
    if (!updateEmail || updateEmail.length > 100)
      return { ok: false, value: false };
    if (!["analyst", "manager", "director", "clerk"].includes(updateRole))
      return { ok: false, value: false };
    if (this.state.employeesByEmail.has(updateEmail))
      return { ok: false, value: false };
    emp.name = updateName;
    emp.email = updateEmail;
    emp.role = updateRole;
    emp.timestamp = this.blockHeight;
    this.state.employees.set(empId, emp);
    this.state.employeesByEmail.delete(emp.email);
    this.state.employeesByEmail.set(updateEmail, empId);
    this.state.updates.set(empId, {
      updateName,
      updateEmail,
      updateRole,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  deactivateEmployee(empId: number): Result<boolean> {
    const emp = this.state.employees.get(empId);
    if (!emp) return { ok: false, value: false };
    if (this.caller !== emp.govId) return { ok: false, value: false };
    emp.verified = false;
    this.state.employees.set(empId, emp);
    return { ok: true, value: true };
  }

  getTotalEmployees(): Result<number> {
    return { ok: true, value: this.state.nextEmployeeId };
  }
}

describe("EmployeeRegistry", () => {
  let contract: EmployeeRegistryMock;

  beforeEach(() => {
    contract = new EmployeeRegistryMock();
    contract.reset();
  });

  it("registers an employee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const emp = contract.getEmployee(0);
    expect(emp?.name).toBe("John Doe");
    expect(emp?.govId).toBe("GOV123");
    expect(emp?.verified).toBe(false);
    expect(contract.isEmployeeRegistered("GOV123")).toBe(true);
  });

  it("rejects duplicate gov id", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const result = contract.registerEmployee(
      "GOV123",
      "Jane Doe",
      "jane@example.com",
      "FDA",
      1985,
      "manager",
      hash,
      "level2",
      "Health"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_EMPLOYEE_ALREADY_REGISTERED);
  });

  it("rejects duplicate email", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const result = contract.registerEmployee(
      "GOV456",
      "Jane Doe",
      "john@example.com",
      "FDA",
      1985,
      "manager",
      hash,
      "level2",
      "Health"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_EMPLOYEE_ALREADY_REGISTERED);
  });

  it("rejects invalid gov id length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerEmployee(
      "TOO_LONG_GOV_ID_1234567890",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_GOV_ID);
  });

  it("rejects invalid name length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const longName = "a".repeat(101);
    const result = contract.registerEmployee(
      "GOV123",
      longName,
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });

  it("rejects invalid dob", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1800,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DOB);
  });

  it("rejects invalid role", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "invalid",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ROLE);
  });

  it("rejects invalid doc hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("short", "hex");
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DOC_HASH);
  });

  it("rejects invalid clearance", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level0",
      "Environment"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CLEARANCE);
  });

  it("rejects invalid department length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const longDept = "a".repeat(51);
    const result = contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      longDept
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DEPARTMENT);
  });

  it("verifies employee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const result = contract.verifyEmployee(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const emp = contract.getEmployee(0);
    expect(emp?.verified).toBe(true);
    expect(contract.isEmployeeVerified("GOV123")).toBe(true);
  });

  it("rejects verification without authority", () => {
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const result = contract.verifyEmployee(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("updates employee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "Old Name",
      "old@example.com",
      "EPA",
      1990,
      "clerk",
      hash,
      "level1",
      "Environment"
    );
    contract.caller = "GOV123";
    const result = contract.updateEmployee(
      0,
      "New Name",
      "new@example.com",
      "manager"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const emp = contract.getEmployee(0);
    expect(emp?.name).toBe("New Name");
    expect(emp?.role).toBe("manager");
    const update = contract.state.updates.get(0);
    expect(update?.updateName).toBe("New Name");
  });

  it("rejects update for non-existent employee", () => {
    contract.caller = "GOV123";
    const result = contract.updateEmployee(
      99,
      "New Name",
      "new@example.com",
      "manager"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-employee", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    contract.caller = "GOV456";
    const result = contract.updateEmployee(
      0,
      "New Name",
      "new@example.com",
      "manager"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("deactivates employee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    contract.verifyEmployee(0);
    contract.caller = "GOV123";
    const result = contract.deactivateEmployee(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const emp = contract.getEmployee(0);
    expect(emp?.verified).toBe(false);
  });

  it("rejects deactivate for non-existent", () => {
    contract.caller = "GOV123";
    const result = contract.deactivateEmployee(99);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct total employees", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "One",
      "one@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    contract.registerEmployee(
      "GOV456",
      "Two",
      "two@example.com",
      "FDA",
      1985,
      "manager",
      hash,
      "level2",
      "Health"
    );
    const result = contract.getTotalEmployees();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("retrieves employee by gov id correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const emp = contract.getEmployeeByGovId("GOV123");
    expect(emp?.name).toBe("John Doe");
    expect(emp?.govId).toBe("GOV123");
  });

  it("retrieves employee by email correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "John Doe",
      "john@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const emp = contract.getEmployeeByEmail("john@example.com");
    expect(emp?.name).toBe("John Doe");
    expect(emp?.email).toBe("john@example.com");
  });

  it("handles max employees exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxEmployees = 1;
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerEmployee(
      "GOV123",
      "One",
      "one@example.com",
      "EPA",
      1990,
      "analyst",
      hash,
      "level1",
      "Environment"
    );
    const result = contract.registerEmployee(
      "GOV456",
      "Two",
      "two@example.com",
      "FDA",
      1985,
      "manager",
      hash,
      "level2",
      "Health"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_EMPLOYEES_EXCEEDED);
  });
});
