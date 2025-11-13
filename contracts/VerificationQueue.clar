(define-constant ERR-INVALID-CONTRIB-ID u100)
(define-constant ERR-INVALID-STAKE-AMOUNT u101)
(define-constant ERR-INVALID-VOTE u102)
(define-constant ERR-QUEUE-ALREADY-EXISTS u103)
(define-constant ERR-QUEUE-NOT-FOUND u104)
(define-constant ERR-NOT-CONTRIBUTOR u105)
(define-constant ERR-NOT-VERIFIER u106)
(define-constant ERR-INVALID-QUEUE-STATUS u107)
(define-constant ERR-MAX-QUEUES-EXCEEDED u108)
(define-constant ERR-INVALID-TIMEOUT u109)
(define-constant ERR-INVALID-MIN-VOTES u110)
(define-constant ERR-VOTE-ALREADY-CAST u111)
(define-constant ERR-INSUFFICIENT-STAKE u112)
(define-constant ERR-INVALID-PRIORITY u113)
(define-data-var next-queue-id uint u0)
(define-data-var max-queues uint u2000)
(define-data-var authority-contract (optional principal) none)
(define-map queues
  uint
  {
    contrib-id: uint,
    contributor: principal,
    status: (string-ascii 20),
    min-votes: uint,
    timeout: uint,
    priority: uint,
    timestamp: uint,
    votes-yes: uint,
    votes-no: uint
  }
)
(define-map votes
  { queue-id: uint, voter: principal }
  {
    vote: bool,
    stake: uint,
    timestamp: uint
  }
)
(define-map queue-by-contrib
  uint
  uint)
(define-map queue-updates
  uint
  {
    update-status: (string-ascii 20),
    update-min-votes: uint,
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-queue (id uint))
  (map-get? queues id)
)
(define-read-only (get-vote (queue-id uint) (voter principal))
  (map-get? votes { queue-id: queue-id, voter: voter })
)
(define-read-only (get-queue-by-contrib (contrib-id uint))
  (map-get? queue-by-contrib contrib-id)
)
(define-read-only (is-queue-registered (contrib-id uint))
  (is-some (map-get? queue-by-contrib contrib-id))
)
(define-read-only (get-total-queues)
  (var-get next-queue-id)
)
(define-private (validate-contrib-id (id uint))
  (if (> id u0)
      (ok true)
      (err ERR-INVALID-CONTRIB-ID))
)
(define-private (validate-stake-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-STAKE-AMOUNT))
)
(define-private (validate-vote (v bool))
  (ok true)
)
(define-private (validate-status (s (string-ascii 20)))
  (if (or (is-eq s "pending") (is-eq s "verified") (is-eq s "rejected"))
      (ok true)
      (err ERR-INVALID-QUEUE-STATUS))
)
(define-private (validate-timeout (t uint))
  (if (> t block-height)
      (ok true)
      (err ERR-INVALID-TIMEOUT))
)
(define-private (validate-min-votes (m uint))
  (if (and (> m u0) (<= m u100))
      (ok true)
      (err ERR-INVALID-MIN-VOTES))
)
(define-private (validate-priority (p uint))
  (if (<= p u10)
      (ok true)
      (err ERR-INVALID-PRIORITY))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (asserts! (is-none (var-get authority-contract)) (err u0))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-queues (new-max uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err u0))
    (asserts! (> new-max u0) (err u0))
    (var-set max-queues new-max)
    (ok true)
  )
)
(define-public (enqueue-contribution
  (contrib-id uint)
  (min-votes uint)
  (timeout uint)
  (priority uint)
)
  (let (
        (next-id (var-get next-queue-id))
        (current-max (var-get max-queues))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-QUEUES-EXCEEDED))
    (try! (validate-contrib-id contrib-id))
    (try! (validate-min-votes min-votes))
    (try! (validate-timeout timeout))
    (try! (validate-priority priority))
    (asserts! (is-none (map-get? queue-by-contrib contrib-id)) (err ERR-QUEUE-ALREADY-EXISTS))
    (if (is-some (var-get authority-contract))
        (let ((auth (unwrap! (var-get authority-contract) (err u0))))
          (contract-call? .data-contribution get-contribution contrib-id)
        )
        (ok true)
    )
    (map-set queues next-id
      {
        contrib-id: contrib-id,
        contributor: tx-sender,
        status: "pending",
        min-votes: min-votes,
        timeout: timeout,
        priority: priority,
        timestamp: block-height,
        votes-yes: u0,
        votes-no: u0
      }
    )
    (map-set queue-by-contrib contrib-id next-id)
    (var-set next-queue-id (+ next-id u1))
    (print { event: "queue-enqueued", id: next-id, contrib-id: contrib-id })
    (ok next-id)
  )
)
(define-public (cast-vote
  (queue-id uint)
  (vote bool)
  (stake uint)
)
  (let ((queue (map-get? queues queue-id)))
    (match queue
      q
        (begin
          (asserts! (is-eq (get status q) "pending") (err ERR-INVALID-QUEUE-STATUS))
          (asserts! (not (is-some (map-get? votes { queue-id: queue-id, voter: tx-sender }))) (err ERR-VOTE-ALREADY-CAST))
          (try! (validate-vote vote))
          (try! (validate-stake-amount stake))
          (asserts! (<= stake (get min-votes q)) (err ERR-INSUFFICIENT-STAKE))
          (if vote
              (map-set queues queue-id
                {
                  contrib-id: (get contrib-id q),
                  contributor: (get contributor q),
                  status: (get status q),
                  min-votes: (get min-votes q),
                  timeout: (get timeout q),
                  priority: (get priority q),
                  timestamp: (get timestamp q),
                  votes-yes: (+ (get votes-yes q) u1),
                  votes-no: (get votes-no q)
                }
              )
              (map-set queues queue-id
                {
                  contrib-id: (get contrib-id q),
                  contributor: (get contributor q),
                  status: (get status q),
                  min-votes: (get min-votes q),
                  timeout: (get timeout q),
                  priority: (get priority q),
                  timestamp: (get timestamp q),
                  votes-yes: (get votes-yes q),
                  votes-no: (+ (get votes-no q) u1)
                }
              )
          )
          (map-set votes { queue-id: queue-id, voter: tx-sender }
            {
              vote: vote,
              stake: stake,
              timestamp: block-height
            }
          )
          (print { event: "vote-cast", queue-id: queue-id, vote: vote })
          (ok true)
        )
      (err ERR-QUEUE-NOT-FOUND)
    )
  )
)
(define-public (update-queue-status
  (queue-id uint)
  (new-status (string-ascii 20))
)
  (let ((queue (map-get? queues queue-id)))
    (match queue
      q
        (begin
          (asserts! (is-eq (get contributor q) tx-sender) (err ERR-NOT-CONTRIBUTOR))
          (try! (validate-status new-status))
          (map-set queues queue-id
            {
              contrib-id: (get contrib-id q),
              contributor: (get contributor q),
              status: new-status,
              min-votes: (get min-votes q),
              timeout: (get timeout q),
              priority: (get priority q),
              timestamp: block-height,
              votes-yes: (get votes-yes q),
              votes-no: (get votes-no q)
            }
          )
          (map-set queue-updates queue-id
            {
              update-status: new-status,
              update-min-votes: (get min-votes q),
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "queue-status-updated", queue-id: queue-id, status: new-status })
          (ok true)
        )
      (err ERR-QUEUE-NOT-FOUND)
    )
  )
)
(define-public (withdraw-vote (queue-id uint))
  (let ((vote (map-get? votes { queue-id: queue-id, voter: tx-sender })))
    (match vote
      v
        (begin
          (asserts! (is-eq (get vote v) true) (err ERR-NOT-VERIFIER))
          (map-delete votes { queue-id: queue-id, voter: tx-sender })
          (print { event: "vote-withdrawn", queue-id: queue-id })
          (ok true)
        )
      (err u0)
    )
  )
)
(define-public (check-queue-resolution (queue-id uint))
  (let ((queue (map-get? queues queue-id)))
    (match queue
      q
        (if (> block-height (get timeout q))
            (if (>= (get votes-yes q) (get min-votes q))
                (begin
                  (map-set queues queue-id
                    {
                      contrib-id: (get contrib-id q),
                      contributor: (get contributor q),
                      status: "verified",
                      min-votes: (get min-votes q),
                      timeout: (get timeout q),
                      priority: (get priority q),
                      timestamp: (get timestamp q),
                      votes-yes: (get votes-yes q),
                      votes-no: (get votes-no q)
                    }
                  )
                  (ok "verified")
                )
                (begin
                  (map-set queues queue-id
                    {
                      contrib-id: (get contrib-id q),
                      contributor: (get contributor q),
                      status: "rejected",
                      min-votes: (get min-votes q),
                      timeout: (get timeout q),
                      priority: (get priority q),
                      timestamp: (get timestamp q),
                      votes-yes: (get votes-yes q),
                      votes-no: (get votes-no q)
                    }
                  )
                  (ok "rejected")
                )
            )
            (ok "pending")
        )
      (err ERR-QUEUE-NOT-FOUND)
    )
  )
)