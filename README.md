# 🌟 OpenGov Rewards: Incentivizing Open Data Contributions

Welcome to OpenGov Rewards, a Web3 platform built on the Stacks blockchain that motivates government employees to share valuable open data! By leveraging blockchain transparency and token incentives, this project tackles the real-world problem of data silos in government agencies, where employees often lack motivation to contribute datasets due to bureaucracy, lack of recognition, or inadequate rewards. Employees can earn fungible tokens for verified contributions, fostering a culture of open data that benefits researchers, businesses, and the public while ensuring immutability and fair distribution.

This project involves 8 smart contracts written in Clarity, handling everything from token minting to governance and reward claims.

## ✨ Features
🔑 Employee registration with verified government identities  
💰 Earn reward tokens for submitting open datasets  
✅ Community verification of data quality and usefulness  
📊 Immutable ledger of contributions and rewards  
🏆 Leaderboard for top contributors with bonus multipliers  
🤝 Governance voting for reward pool allocation  
🔒 Secure data hashing to prevent tampering  
📈 Token staking for enhanced rewards and influence  

## 🛠 How It Works
**For Government Employees (Contributors)**  
- Register your profile using the `EmployeeRegistry` contract to link your government ID (via off-chain verification hashed on-chain).  
- Submit a dataset by generating a SHA-256 hash of your data file and calling the `DataContribution` contract with the hash, metadata (e.g., description, category like "environmental" or "health"), and a public link to the open data repository.  
- The `VerificationQueue` contract queues your submission for community review.  
- Once verified (via the `DataVerifier` contract where reviewers stake tokens to vote), rewards are minted from the `RewardToken` contract and distributed via the `RewardDistributor` contract. Top contributors get bonuses based on the `Leaderboard` contract.  

**For Reviewers and Community Members**  
- Stake tokens using the `StakingPool` contract to participate in verifying submissions—earn a share of fees if your vote aligns with the majority.  
- Use the `GovernanceDAO` contract to vote on key decisions, like adjusting reward rates or funding new data categories.  
- Query the `DataContribution` contract with a hash to view details and confirm ownership/validity.  

**Behind the Scenes**  
The system uses 8 interconnected Clarity smart contracts:  
1. `RewardToken`: Manages the fungible token (e.g., OGR tokens) for incentives.  
2. `EmployeeRegistry`: Handles user profiles and identity verification.  
3. `DataContribution`: Registers dataset hashes and metadata immutably.  
4. `VerificationQueue`: Manages the queue for pending reviews.  
5. `DataVerifier`: Processes votes and validates contributions.  
6. `RewardDistributor`: Calculates and distributes rewards based on verification outcomes.  
7. `StakingPool`: Allows staking for reviewers and bonus multipliers.  
8. `GovernanceDAO`: Enables token holders to govern the protocol (e.g., parameter changes).  

Boom! Your contributions are now rewarded transparently, encouraging more open data sharing and reducing government data silos.