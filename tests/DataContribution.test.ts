import { describe, it, expect, beforeEach } from "vitest";
import {
  stringAsciiCV,
  stringUtf8CV,
  uintCV,
  bufferCV,
} from "@stacks/transactions";

const ERR_NOT_VERIFIED_EMPLOYEE = 100;
const ERR_INVALID_HASH = 101;
const ERR_INVALID_TITLE = 102;
const ERR_INVALID_DESCRIPTION = 103;
const ERR_INVALID_CATEGORY_TYPE = 113;
const ERR_INVALID_IPFS_LINK = 105;
const ERR_INVALID_VERSION = 114;
const ERR_INVALID_SENSITIVITY = 115;
const ERR_INVALID_LICENSE = 116;
const ERR_CONTRIBUTION_ALREADY_EXISTS = 107;
const ERR_CONTRIBUTION_NOT_FOUND = 108;
const ERR_NOT_CONTRIBUTOR = 109;
const ERR_MAX_CONTRIBUTIONS_EXCEEDED = 111;

interface Contribution {
  contributor: string;
  dataHash: Buffer;
  title: string;
  description: string;
  category: string;
  ipfsLink: string;
  timestamp: number;
  version: number;
  sensitivity: string;
  license: string;
  status: boolean;
}

interface Update {
  updateTitle: string;
  updateDescription: string;
  updateIpfsLink: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class DataContributionMock {
  state: {
    nextContribId: number;
    maxContributions: number;
    authorityContract: string | null;
    contributions: Map<number, Contribution>;
    contributionsByHash: Map<string, number>;
    contributorCounts: Map<string, number>;
    updates: Map<number, Update>;
  } = {
    nextContribId: 0,
    maxContributions: 5000,
    authorityContract: null,
    contributions: new Map(),
    contributionsByHash: new Map(),
    contributorCounts: new Map(),
    updates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  verifiedEmployees: Set<string> = new Set(["ST1TEST"]);

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextContribId: 0,
      maxContributions: 5000,
      authorityContract: null,
      contributions: new Map(),
      contributionsByHash: new Map(),
      contributorCounts: new Map(),
      updates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.verifiedEmployees = new Set(["ST1TEST"]);
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (this.state.authorityContract !== null)
      return { ok: false, value: false };
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxContributions(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxContributions = newMax;
    return { ok: true, value: true };
  }

  isVerifiedEmployee(contributor: string): Result<boolean> {
    return { ok: true, value: this.verifiedEmployees.has(contributor) };
  }

  registerContribution(
    dataHash: Buffer,
    title: string,
    description: string,
    category: string,
    ipfsLink: string,
    version: number,
    sensitivity: string,
    license: string
  ): Result<number> {
    if (this.state.nextContribId >= this.state.maxContributions)
      return { ok: false, value: ERR_MAX_CONTRIBUTIONS_EXCEEDED };
    if (!this.isVerifiedEmployee(this.caller).value)
      return { ok: false, value: ERR_NOT_VERIFIED_EMPLOYEE };
    if (dataHash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (!title || title.length > 100)
      return { ok: false, value: ERR_INVALID_TITLE };
    if (!description || description.length > 500)
      return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (
      ![
        "environmental",
        "health",
        "economic",
        "social",
        "infrastructure",
      ].includes(category)
    )
      return { ok: false, value: ERR_INVALID_CATEGORY_TYPE };
    if (!ipfsLink || ipfsLink.length > 100)
      return { ok: false, value: ERR_INVALID_IPFS_LINK };
    if (version <= 0) return { ok: false, value: ERR_INVALID_VERSION };
    if (!["public", "internal", "restricted"].includes(sensitivity))
      return { ok: false, value: ERR_INVALID_SENSITIVITY };
    if (!license || license.length > 50)
      return { ok: false, value: ERR_INVALID_LICENSE };
    const hashStr = dataHash.toString("hex");
    if (this.state.contributionsByHash.has(hashStr))
      return { ok: false, value: ERR_CONTRIBUTION_ALREADY_EXISTS };
    if (!this.state.authorityContract)
      return { ok: false, value: ERR_NOT_VERIFIED_EMPLOYEE };
    const currentCount = this.state.contributorCounts.get(this.caller) || 0;
    this.state.contributorCounts.set(this.caller, currentCount + 1);
    const id = this.state.nextContribId;
    const contrib: Contribution = {
      contributor: this.caller,
      dataHash,
      title,
      description,
      category,
      ipfsLink,
      timestamp: this.blockHeight,
      version,
      sensitivity,
      license,
      status: true,
    };
    this.state.contributions.set(id, contrib);
    this.state.contributionsByHash.set(hashStr, id);
    this.state.nextContribId++;
    return { ok: true, value: id };
  }

  getContribution(id: number): Contribution | null {
    return this.state.contributions.get(id) || null;
  }

  getContributionByHash(hash: Buffer): Contribution | null {
    const hashStr = hash.toString("hex");
    const id = this.state.contributionsByHash.get(hashStr);
    return id !== undefined ? this.state.contributions.get(id) || null : null;
  }

  getContributorCount(contributor: string): number {
    return this.state.contributorCounts.get(contributor) || 0;
  }

  updateContribution(
    id: number,
    updateTitle: string,
    updateDescription: string,
    updateIpfsLink: string
  ): Result<boolean> {
    const contrib = this.state.contributions.get(id);
    if (!contrib) return { ok: false, value: false };
    if (contrib.contributor !== this.caller) return { ok: false, value: false };
    if (!updateTitle || updateTitle.length > 100)
      return { ok: false, value: false };
    if (!updateDescription || updateDescription.length > 500)
      return { ok: false, value: false };
    if (!updateIpfsLink || updateIpfsLink.length > 100)
      return { ok: false, value: false };
    const updated: Contribution = {
      ...contrib,
      title: updateTitle,
      description: updateDescription,
      ipfsLink: updateIpfsLink,
      version: contrib.version + 1,
      timestamp: this.blockHeight,
    };
    this.state.contributions.set(id, updated);
    this.state.updates.set(id, {
      updateTitle,
      updateDescription,
      updateIpfsLink,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  deactivateContribution(id: number): Result<boolean> {
    const contrib = this.state.contributions.get(id);
    if (!contrib) return { ok: false, value: false };
    if (contrib.contributor !== this.caller) return { ok: false, value: false };
    const deactivated: Contribution = { ...contrib, status: false };
    this.state.contributions.set(id, deactivated);
    return { ok: true, value: true };
  }

  getTotalContributions(): Result<number> {
    return { ok: true, value: this.state.nextContribId };
  }
}

describe("DataContribution", () => {
  let contract: DataContributionMock;

  beforeEach(() => {
    contract = new DataContributionMock();
    contract.reset();
  });

  it("registers a contribution successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Climate Data",
      "Annual climate metrics",
      "environmental",
      "QmExample",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const contrib = contract.getContribution(0);
    expect(contrib?.title).toBe("Climate Data");
    expect(contrib?.category).toBe("environmental");
    expect(contrib?.status).toBe(true);
    expect(contract.getContributorCount("ST1TEST")).toBe(1);
  });

  it("rejects duplicate hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash,
      "Climate Data",
      "Annual climate metrics",
      "environmental",
      "QmExample",
      1,
      "public",
      "CC0"
    );
    const result = contract.registerContribution(
      hash,
      "Duplicate",
      "Another desc",
      "health",
      "QmOther",
      1,
      "internal",
      "MIT"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_CONTRIBUTION_ALREADY_EXISTS);
  });

  it("rejects non-verified employee", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.verifiedEmployees = new Set();
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "economic",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_VERIFIED_EMPLOYEE);
  });

  it("rejects invalid hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("short", "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "social",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid title length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const longTitle = "a".repeat(101);
    const result = contract.registerContribution(
      hash,
      longTitle,
      "Desc",
      "infrastructure",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TITLE);
  });

  it("rejects invalid category", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "invalid",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CATEGORY_TYPE);
  });

  it("rejects invalid ipfs link", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "health",
      "",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_IPFS_LINK);
  });

  it("rejects invalid version", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "economic",
      "QmLink",
      0,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VERSION);
  });

  it("rejects invalid sensitivity", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "social",
      "QmLink",
      1,
      "secret",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SENSITIVITY);
  });

  it("rejects invalid license length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const longLicense = "a".repeat(51);
    const result = contract.registerContribution(
      hash,
      "Test",
      "Desc",
      "environmental",
      "QmLink",
      1,
      "public",
      longLicense
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LICENSE);
  });

  it("updates contribution successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash,
      "Old Title",
      "Old Desc",
      "health",
      "QmOld",
      1,
      "public",
      "CC0"
    );
    const result = contract.updateContribution(
      0,
      "New Title",
      "New Desc",
      "QmNew"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const contrib = contract.getContribution(0);
    expect(contrib?.title).toBe("New Title");
    expect(contrib?.version).toBe(2);
    const update = contract.state.updates.get(0);
    expect(update?.updateTitle).toBe("New Title");
  });

  it("rejects update for non-existent contribution", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateContribution(
      99,
      "New Title",
      "New Desc",
      "QmNew"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-contributor", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash,
      "Title",
      "Desc",
      "economic",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    contract.caller = "ST2FAKE";
    const result = contract.updateContribution(
      0,
      "New Title",
      "New Desc",
      "QmNew"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("deactivates contribution successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash,
      "Title",
      "Desc",
      "social",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    const result = contract.deactivateContribution(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const contrib = contract.getContribution(0);
    expect(contrib?.status).toBe(false);
  });

  it("rejects deactivate for non-existent", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.deactivateContribution(99);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct total contributions", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash1 = Buffer.from("deadbeef".repeat(8), "hex");
    const hash2 = Buffer.from("beefdead".repeat(8), "hex");
    contract.registerContribution(
      hash1,
      "One",
      "Desc1",
      "infrastructure",
      "Qm1",
      1,
      "public",
      "CC0"
    );
    contract.registerContribution(
      hash2,
      "Two",
      "Desc2",
      "health",
      "Qm2",
      1,
      "internal",
      "MIT"
    );
    const result = contract.getTotalContributions();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("retrieves contribution by hash correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash,
      "Title",
      "Desc",
      "environmental",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    const contrib = contract.getContributionByHash(hash);
    expect(contrib?.title).toBe("Title");
    expect(contrib?.dataHash.toString("hex")).toBe(hash.toString("hex"));
  });

  it("rejects registration without authority", () => {
    const hash = Buffer.from("deadbeef".repeat(8), "hex");
    const result = contract.registerContribution(
      hash,
      "Title",
      "Desc",
      "economic",
      "QmLink",
      1,
      "public",
      "CC0"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_VERIFIED_EMPLOYEE);
  });

  it("handles max contributions exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxContributions = 1;
    const hash1 = Buffer.from("deadbeef".repeat(8), "hex");
    contract.registerContribution(
      hash1,
      "One",
      "Desc",
      "social",
      "Qm1",
      1,
      "public",
      "CC0"
    );
    const hash2 = Buffer.from("beefdead".repeat(8), "hex");
    const result = contract.registerContribution(
      hash2,
      "Two",
      "Desc",
      "infrastructure",
      "Qm2",
      1,
      "internal",
      "MIT"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_CONTRIBUTIONS_EXCEEDED);
  });

  it("parses Clarity values correctly", () => {
    const title = stringAsciiCV("Test Title");
    const desc = stringUtf8CV("Test Description");
    const version = uintCV(1);
    const hash = bufferCV(Buffer.from("deadbeef".repeat(8), "hex"));
    expect(title.value).toBe("Test Title");
    expect(desc.value).toBe("Test Description");
    expect(version.value.toString()).toBe("1");
    expect(hash.value.toString("hex")).toBe(
      "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef"
    );
  });
});
