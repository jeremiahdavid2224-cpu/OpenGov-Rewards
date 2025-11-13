(define-constant ERR-NOT-VERIFIED-EMPLOYEE u100)
(define-constant ERR-INVALID-HASH u101)
(define-constant ERR-INVALID-TITLE u102)
(define-constant ERR-INVALID-DESCRIPTION u103)
(define-constant ERR-INVALID-CATEGORY u104)
(define-constant ERR-INVALID-IPFS-LINK u105)
(define-constant ERR-INVALID-TIMESTAMP u106)
(define-constant ERR-CONTRIBUTION-ALREADY-EXISTS u107)
(define-constant ERR-CONTRIBUTION-NOT-FOUND u108)
(define-constant ERR-NOT-CONTRIBUTOR u109)
(define-constant ERR-INVALID-UPDATE u110)
(define-constant ERR-MAX-CONTRIBUTIONS-EXCEEDED u111)
(define-constant ERR-INVALID-DATA-SIZE u112)
(define-constant ERR-INVALID-CATEGORY-TYPE u113)
(define-constant ERR-INVALID-VERSION u114)
(define-constant ERR-INVALID-SENSITIVITY u115)
(define-constant ERR-INVALID-LICENSE u116)
(define-data-var next-contrib-id uint u0)
(define-data-var max-contributions uint u5000)
(define-data-var authority-contract (optional principal) none)
(define-map contributions
  uint
  {
    contributor: principal,
    data-hash: (buff 32),
    title: (string-ascii 100),
    description: (string-utf8 500),
    category: (string-ascii 50),
    ipfs-link: (string-ascii 100),
    timestamp: uint,
    version: uint,
    sensitivity: (string-ascii 20),
    license: (string-ascii 50),
    status: bool
  }
)
(define-map contributions-by-hash
  (buff 32)
  uint)
(define-map contributor-counts
  principal
  uint)
(define-map updates
  uint
  {
    update-title: (string-ascii 100),
    update-description: (string-utf8 500),
    update-ipfs-link: (string-ascii 100),
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-contribution (id uint))
  (map-get? contributions id)
)
(define-read-only (get-contribution-by-hash (hash (buff 32)))
  (map-get? contributions-by-hash hash)
)
(define-read-only (get-contributor-count (contributor principal))
  (map-get? contributor-counts contributor)
)
(define-read-only (is-contribution-registered (hash (buff 32)))
  (is-some (map-get? contributions-by-hash hash))
)
(define-read-only (get-total-contributions)
  (var-get next-contrib-id)
)
(define-private (validate-employee-verified (contributor principal))
  (let ((registry-contract (unwrap! (var-get authority-contract) (err ERR-NOT-VERIFIED-EMPLOYEE))))
    (contract-call? .employee-registry is-verified contributor)
  )
)
(define-private (validate-hash (h (buff 32)))
  (if (is-eq (len h) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)
(define-private (validate-title (t (string-ascii 100)))
  (if (and (> (len t) u0) (<= (len t) u100))
      (ok true)
      (err ERR-INVALID-TITLE))
)
(define-private (validate-description (d (string-utf8 500)))
  (if (and (> (len d) u0) (<= (len d) u500))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)
(define-private (validate-category (c (string-ascii 50)))
  (if (or
        (is-eq c "environmental")
        (is-eq c "health")
        (is-eq c "economic")
        (is-eq c "social")
        (is-eq c "infrastructure")
      )
      (ok true)
      (err ERR-INVALID-CATEGORY-TYPE))
)
(define-private (validate-ipfs-link (l (string-ascii 100)))
  (if (and (> (len l) u0) (<= (len l) u100))
      (ok true)
      (err ERR-INVALID-IPFS-LINK))
)
(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)
(define-private (validate-version (v uint))
  (if (> v u0)
      (ok true)
      (err ERR-INVALID-VERSION))
)
(define-private (validate-sensitivity (s (string-ascii 20)))
  (if (or (is-eq s "public") (is-eq s "internal") (is-eq s "restricted"))
      (ok true)
      (err ERR-INVALID-SENSITIVITY))
)
(define-private (validate-license (lic (string-ascii 50)))
  (if (and (> (len lic) u0) (<= (len lic) u50))
      (ok true)
      (err ERR-INVALID-LICENSE))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (asserts! (is-none (var-get authority-contract)) (err ERR-NOT-VERIFIED-EMPLOYEE))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-contributions (new-max uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-NOT-VERIFIED-EMPLOYEE))
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE))
    (var-set max-contributions new-max)
    (ok true)
  )
)
(define-public (register-contribution
  (data-hash (buff 32))
  (title (string-ascii 100))
  (description (string-utf8 500))
  (category (string-ascii 50))
  (ipfs-link (string-ascii 100))
  (version uint)
  (sensitivity (string-ascii 20))
  (license (string-ascii 50))
)
  (let (
        (next-id (var-get next-contrib-id))
        (current-max (var-get max-contributions))
        (contributor tx-sender)
      )
    (asserts! (< next-id current-max) (err ERR-MAX-CONTRIBUTIONS-EXCEEDED))
    (try! (validate-employee-verified contributor))
    (try! (validate-hash data-hash))
    (try! (validate-title title))
    (try! (validate-description description))
    (try! (validate-category category))
    (try! (validate-ipfs-link ipfs-link))
    (try! (validate-version version))
    (try! (validate-sensitivity sensitivity))
    (try! (validate-license license))
    (asserts! (is-none (map-get? contributions-by-hash data-hash)) (err ERR-CONTRIBUTION-ALREADY-EXISTS))
    (let ((current-count (default-to u0 (get-contributor-count contributor))))
      (map-set contributor-counts contributor (+ current-count u1))
    )
    (map-set contributions next-id
      {
        contributor: contributor,
        data-hash: data-hash,
        title: title,
        description: description,
        category: category,
        ipfs-link: ipfs-link,
        timestamp: block-height,
        version: version,
        sensitivity: sensitivity,
        license: license,
        status: true
      }
    )
    (map-set contributions-by-hash data-hash next-id)
    (var-set next-contrib-id (+ next-id u1))
    (print { event: "contribution-registered", id: next-id, hash: data-hash })
    (ok next-id)
  )
)
(define-public (update-contribution
  (contrib-id uint)
  (update-title (string-ascii 100))
  (update-description (string-utf8 500))
  (update-ipfs-link (string-ascii 100))
)
  (let ((contrib (map-get? contributions contrib-id)))
    (match contrib
      c
        (begin
          (asserts! (is-eq (get contributor c) tx-sender) (err ERR-NOT-CONTRIBUTOR))
          (try! (validate-title update-title))
          (try! (validate-description update-description))
          (try! (validate-ipfs-link update-ip-link))
          (map-set contributions contrib-id
            {
              contributor: (get contributor c),
              data-hash: (get data-hash c),
              title: update-title,
              description: update-description,
              category: (get category c),
              ipfs-link: update-ipfs-link,
              timestamp: block-height,
              version: (+ (get version c) u1),
              sensitivity: (get sensitivity c),
              license: (get license c),
              status: (get status c)
            }
          )
          (map-set updates contrib-id
            {
              update-title: update-title,
              update-description: update-description,
              update-ipfs-link: update-ipfs-link,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "contribution-updated", id: contrib-id })
          (ok true)
        )
      (err ERR-CONTRIBUTION-NOT-FOUND)
    )
  )
)
(define-public (deactivate-contribution (contrib-id uint))
  (let ((contrib (map-get? contributions contrib-id)))
    (match contrib
      c
        (begin
          (asserts! (is-eq (get contributor c) tx-sender) (err ERR-NOT-CONTRIBUTOR))
          (map-set contributions contrib-id
            {
              contributor: (get contributor c),
              data-hash: (get data-hash c),
              title: (get title c),
              description: (get description c),
              category: (get category c),
              ipfs-link: (get ipfs-link c),
              timestamp: (get timestamp c),
              version: (get version c),
              sensitivity: (get sensitivity c),
              license: (get license c),
              status: false
            }
          )
          (print { event: "contribution-deactivated", id: contrib-id })
          (ok true)
        )
      (err ERR-CONTRIBUTION-NOT-FOUND)
    )
  )
)