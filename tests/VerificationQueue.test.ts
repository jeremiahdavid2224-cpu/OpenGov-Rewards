import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV, boolCV } from "@stacks/transactions";

const ERR_INVALID_CONTRIB_ID = 100;
const ERR_INVALID_STAKE_AMOUNT = 101;
const ERR_INVALID_VOTE = 102;
const ERR_QUEUE_ALREADY_EXISTS = 103;
const ERR_QUEUE_NOT_FOUND = 104;
const ERR_NOT_CONTRIBUTOR = 105;
const ERR_NOT_VERIFIER = 106;
const ERR_INVALID_QUEUE_STATUS = 107;
const ERR_MAX_QUEUES_EXCEEDED = 108;
const ERR_INVALID_TIMEOUT = 109;
const ERR_INVALID_MIN_VOTES = 110;
const ERR_VOTE_ALREADY_CAST = 111;
const ERR_INSUFFICIENT_STAKE = 112;
const ERR_INVALID_PRIORITY = 113;

interface Queue {
  contribId: number;
  contributor: string;
  status: string;
  minVotes: number;
  timeout: number;
  priority: number;
  timestamp: number;
  votesYes: number;
  votesNo: number;
}

interface Vote {
  vote: boolean;
  stake: number;
  timestamp: number;
}

interface Update {
  updateStatus: string;
  updateMinVotes: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class VerificationQueueMock {
  state: {
    nextQueueId: number;
    maxQueues: number;
    authorityContract: string | null;
    queues: Map<number, Queue>;
    votes: Map<string, Vote>;
    queueByContrib: Map<number, number>;
    queueUpdates: Map<number, Update>;
  } = {
    nextQueueId: 0,
    maxQueues: 2000,
    authorityContract: null,
    queues: new Map(),
    votes: new Map(),
    queueByContrib: new Map(),
    queueUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextQueueId: 0,
      maxQueues: 2000,
      authorityContract: null,
      queues: new Map(),
      votes: new Map(),
      queueByContrib: new Map(),
      queueUpdates: new Map(),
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

  setMaxQueues(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: false };
    this.state.maxQueues = newMax;
    return { ok: true, value: true };
  }

  getContribution(contribId: number): Result<any> {
    return { ok: true, value: { exists: true } };
  }

  enqueueContribution(
    contribId: number,
    minVotes: number,
    timeout: number,
    priority: number
  ): Result<number> {
    if (this.state.nextQueueId >= this.state.maxQueues)
      return { ok: false, value: ERR_MAX_QUEUES_EXCEEDED };
    if (contribId <= 0) return { ok: false, value: ERR_INVALID_CONTRIB_ID };
    if (minVotes <= 0 || minVotes > 100)
      return { ok: false, value: ERR_INVALID_MIN_VOTES };
    if (timeout <= this.blockHeight)
      return { ok: false, value: ERR_INVALID_TIMEOUT };
    if (priority > 10) return { ok: false, value: ERR_INVALID_PRIORITY };
    if (this.state.queueByContrib.has(contribId))
      return { ok: false, value: ERR_QUEUE_ALREADY_EXISTS };
    if (this.state.authorityContract) {
      const contribResult = this.getContribution(contribId);
      if (!contribResult.ok) return contribResult;
    }
    const id = this.state.nextQueueId;
    const queue: Queue = {
      contribId,
      contributor: this.caller,
      status: "pending",
      minVotes,
      timeout,
      priority,
      timestamp: this.blockHeight,
      votesYes: 0,
      votesNo: 0,
    };
    this.state.queues.set(id, queue);
    this.state.queueByContrib.set(contribId, id);
    this.state.nextQueueId++;
    return { ok: true, value: id };
  }

  getQueue(id: number): Queue | null {
    return this.state.queues.get(id) || null;
  }

  getVote(queueId: number, voter: string): Vote | null {
    return this.state.votes.get(`${queueId}-${voter}`) || null;
  }

  getQueueByContrib(contribId: number): number | null {
    return this.state.queueByContrib.get(contribId) || null;
  }

  castVote(queueId: number, vote: boolean, stake: number): Result<boolean> {
    const queue = this.state.queues.get(queueId);
    if (!queue) return { ok: false, value: false };
    if (queue.status !== "pending")
      return { ok: false, value: ERR_INVALID_QUEUE_STATUS };
    const voteKey = `${queueId}-${this.caller}`;
    if (this.state.votes.has(voteKey))
      return { ok: false, value: ERR_VOTE_ALREADY_CAST };
    if (stake <= 0) return { ok: false, value: ERR_INVALID_STAKE_AMOUNT };
    if (stake > queue.minVotes)
      return { ok: false, value: ERR_INSUFFICIENT_STAKE };
    if (vote) {
      queue.votesYes += 1;
    } else {
      queue.votesNo += 1;
    }
    this.state.queues.set(queueId, queue);
    this.state.votes.set(voteKey, {
      vote,
      stake,
      timestamp: this.blockHeight,
    });
    return { ok: true, value: true };
  }

  updateQueueStatus(queueId: number, newStatus: string): Result<boolean> {
    const queue = this.state.queues.get(queueId);
    if (!queue) return { ok: false, value: false };
    if (queue.contributor !== this.caller)
      return { ok: false, value: ERR_NOT_CONTRIBUTOR };
    if (!["pending", "verified", "rejected"].includes(newStatus))
      return { ok: false, value: ERR_INVALID_QUEUE_STATUS };
    queue.status = newStatus;
    queue.timestamp = this.blockHeight;
    this.state.queues.set(queueId, queue);
    this.state.queueUpdates.set(queueId, {
      updateStatus: newStatus,
      updateMinVotes: queue.minVotes,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  withdrawVote(queueId: number): Result<boolean> {
    const voteKey = `${queueId}-${this.caller}`;
    const vote = this.state.votes.get(voteKey);
    if (!vote || !vote.vote) return { ok: false, value: ERR_NOT_VERIFIER };
    this.state.votes.delete(voteKey);
    const queue = this.state.queues.get(queueId);
    if (queue && vote.vote) {
      queue.votesYes -= 1;
      this.state.queues.set(queueId, queue);
    }
    return { ok: true, value: true };
  }

  checkQueueResolution(queueId: number): Result<string> {
    const queue = this.state.queues.get(queueId);
    if (!queue) return { ok: false, value: ERR_QUEUE_NOT_FOUND };
    if (this.blockHeight > queue.timeout) {
      if (queue.votesYes >= queue.minVotes) {
        queue.status = "verified";
        this.state.queues.set(queueId, queue);
        return { ok: true, value: "verified" };
      } else {
        queue.status = "rejected";
        this.state.queues.set(queueId, queue);
        return { ok: true, value: "rejected" };
      }
    }
    return { ok: true, value: "pending" };
  }

  getTotalQueues(): Result<number> {
    return { ok: true, value: this.state.nextQueueId };
  }
}

describe("VerificationQueue", () => {
  let contract: VerificationQueueMock;

  beforeEach(() => {
    contract = new VerificationQueueMock();
    contract.reset();
  });

  it("rejects duplicate contrib id", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.enqueueContribution(1, 10, 200, 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_QUEUE_ALREADY_EXISTS);
  });

  it("rejects invalid contrib id", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.enqueueContribution(0, 5, 100, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CONTRIB_ID);
  });

  it("rejects invalid min votes", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.enqueueContribution(1, 0, 100, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MIN_VOTES);
  });

  it("rejects invalid timeout", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.blockHeight = 100;
    const result = contract.enqueueContribution(1, 5, 50, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TIMEOUT);
  });

  it("rejects invalid priority", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.enqueueContribution(1, 5, 100, 11);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PRIORITY);
  });

  it("casts yes vote successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.castVote(0, true, 3);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const queue = contract.getQueue(0);
    expect(queue?.votesYes).toBe(1);
    const vote = contract.getVote(0, "ST1TEST");
    expect(vote?.vote).toBe(true);
  });

  it("casts no vote successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.castVote(0, false, 3);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const queue = contract.getQueue(0);
    expect(queue?.votesNo).toBe(1);
  });

  it("rejects vote on non-pending queue", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.updateQueueStatus(0, "verified");
    const result = contract.castVote(0, true, 3);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_QUEUE_STATUS);
  });

  it("rejects duplicate vote", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.castVote(0, true, 3);
    const result = contract.castVote(0, false, 4);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_VOTE_ALREADY_CAST);
  });

  it("rejects invalid stake amount", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.castVote(0, true, 0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STAKE_AMOUNT);
  });

  it("updates queue status successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.updateQueueStatus(0, "verified");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const queue = contract.getQueue(0);
    expect(queue?.status).toBe("verified");
    const update = contract.state.queueUpdates.get(0);
    expect(update?.updateStatus).toBe("verified");
  });

  it("rejects status update by non-contributor", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.caller = "ST2TEST";
    const result = contract.updateQueueStatus(0, "verified");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_CONTRIBUTOR);
  });

  it("rejects invalid status", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.updateQueueStatus(0, "invalid");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_QUEUE_STATUS);
  });

  it("withdraws vote successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.castVote(0, true, 3);
    const result = contract.withdrawVote(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const queue = contract.getQueue(0);
    expect(queue?.votesYes).toBe(0);
    expect(contract.getVote(0, "ST1TEST")).toBeNull();
  });

  it("rejects withdraw non-yes vote", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.castVote(0, false, 3);
    const result = contract.withdrawVote(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_VERIFIER);
  });

  it("resolves queue to rejected on timeout", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 10, 1);
    contract.blockHeight = 20;
    const result = contract.checkQueueResolution(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe("rejected");
    const queue = contract.getQueue(0);
    expect(queue?.status).toBe("rejected");
  });

  it("returns pending if not timed out", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.blockHeight = 50;
    const result = contract.checkQueueResolution(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe("pending");
  });

  it("returns total queues correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.enqueueContribution(1, 5, 100, 1);
    contract.enqueueContribution(2, 10, 200, 2);
    const result = contract.getTotalQueues();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("handles max queues exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxQueues = 1;
    contract.enqueueContribution(1, 5, 100, 1);
    const result = contract.enqueueContribution(2, 10, 200, 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_QUEUES_EXCEEDED);
  });
});
