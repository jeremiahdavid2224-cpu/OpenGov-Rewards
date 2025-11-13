(define-constant ERR-INVALID-GOV-ID u100)
(define-constant ERR-INVALID-NAME u101)
(define-constant ERR-INVALID-EMAIL u102)
(define-constant ERR-INVALID-AGENCY u103)
(define-constant ERR-INVALID-DOB u104)
(define-constant ERR-INVALID-ROLE u105)
(define-constant ERR-EMPLOYEE-ALREADY-REGISTERED u106)
(define-constant ERR-EMPLOYEE-NOT-FOUND u107)
(define-constant ERR-NOT-EMPLOYEE u108)
(define-constant ERR-INVALID-UPDATE u109)
(define-constant ERR-MAX-EMPLOYEES-EXCEEDED u110)
(define-constant ERR-INVALID-VERIFICATION-STATUS u111)
(define-constant ERR-INVALID-DOC-HASH u112)
(define-constant ERR-INVALID-CLEARANCE u113)
(define-constant ERR-INVALID-DEPARTMENT u114)
(define-data-var next-employee-id uint u0)
(define-data-var max-employees uint u10000)
(define-data-var authority-contract (optional principal) none)
(define-map employees
  uint
  {
    gov-id: (string-ascii 20),
    name: (string-utf8 100),
    email: (string-ascii 100),
    agency: (string-ascii 50),
    dob: uint,
    role: (string-ascii 50),
    doc-hash: (buff 32),
    clearance: (string-ascii 20),
    department: (string-ascii 50),
    verified: bool,
    timestamp: uint
  }
)
(define-map employees-by-gov-id
  (string-ascii 20)
  uint)
(define-map employees-by-email
  (string-ascii 100)
  uint)
(define-map updates
  uint
  {
    update-name: (string-utf8 100),
    update-email: (string-ascii 100),
    update-role: (string-ascii 50),
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-employee (id uint))
  (map-get? employees id)
)
(define-read-only (get-employee-by-gov-id (gov-id (string-ascii 20)))
  (map-get? employees-by-gov-id gov-id)
)
(define-read-only (get-employee-by-email (email (string-ascii 100)))
  (map-get? employees-by-email email)
)
(define-read-only (is-employee-registered (gov-id (string-ascii 20)))
  (is-some (map-get? employees-by-gov-id gov-id))
)
(define-read-only (is-employee-verified (gov-id (string-ascii 20)))
  (match (map-get? employees-by-gov-id gov-id)
    id
      (let ((emp (unwrap! (map-get? employees id) (err u0))))
        (get verified emp)
      )
    false
  )
)
(define-read-only (get-total-employees)
  (var-get next-employee-id)
)
(define-private (validate-gov-id (id (string-ascii 20)))
  (if (and (> (len id) u0) (<= (len id) u20))
      (ok true)
      (err ERR-INVALID-GOV-ID))
)
(define-private (validate-name (n (string-utf8 100)))
  (if (and (> (len n) u0) (<= (len n) u100))
      (ok true)
      (err ERR-INVALID-NAME))
)
(define-private (validate-email (e (string-ascii 100)))
  (if (and (> (len e) u0) (<= (len e) u100))
      (ok true)
      (err ERR-INVALID-EMAIL))
)
(define-private (validate-agency (a (string-ascii 50)))
  (if (and (> (len a) u0) (<= (len a) u50))
      (ok true)
      (err ERR-INVALID-AGENCY))
)
(define-private (validate-dob (d uint))
  (if (and (> d u1900) (<= d u2025))
      (ok true)
      (err ERR-INVALID-DOB))
)
(define-private (validate-role (r (string-ascii 50)))
  (if (or
        (is-eq r "analyst")
        (is-eq r "manager")
        (is-eq r "director")
        (is-eq r "clerk")
      )
      (ok true)
      (err ERR-INVALID-ROLE))
)
(define-private (validate-doc-hash (h (buff 32)))
  (if (is-eq (len h) u32)
      (ok true)
      (err ERR-INVALID-DOC-HASH))
)
(define-private (validate-clearance (c (string-ascii 20)))
  (if (or (is-eq c "level1") (is-eq c "level2") (is-eq c "level3"))
      (ok true)
      (err ERR-INVALID-CLEARANCE))
)
(define-private (validate-department (dep (string-ascii 50)))
  (if (and (> (len dep) u0) (<= (len dep) u50))
      (ok true)
      (err ERR-INVALID-DEPARTMENT))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (asserts! (is-none (var-get authority-contract)) (err ERR-INVALID-UPDATE))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-employees (new-max uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-UPDATE))
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE))
    (var-set max-employees new-max)
    (ok true)
  )
)
(define-public (register-employee
  (gov-id (string-ascii 20))
  (name (string-utf8 100))
  (email (string-ascii 100))
  (agency (string-ascii 50))
  (dob uint)
  (role (string-ascii 50))
  (doc-hash (buff 32))
  (clearance (string-ascii 20))
  (department (string-ascii 50))
)
  (let (
        (next-id (var-get next-employee-id))
        (current-max (var-get max-employees))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-EMPLOYEES-EXCEEDED))
    (try! (validate-gov-id gov-id))
    (try! (validate-name name))
    (try! (validate-email email))
    (try! (validate-agency agency))
    (try! (validate-dob dob))
    (try! (validate-role role))
    (try! (validate-doc-hash doc-hash))
    (try! (validate-clearance clearance))
    (try! (validate-department department))
    (asserts! (is-none (map-get? employees-by-gov-id gov-id)) (err ERR-EMPLOYEE-ALREADY-REGISTERED))
    (asserts! (is-none (map-get? employees-by-email email)) (err ERR-EMPLOYEE-ALREADY-REGISTERED))
    (if (is-some (var-get authority-contract))
        (let ((auth (unwrap! (var-get authority-contract) (err ERR-INVALID-UPDATE))))
          (contract-call? auth verify-registration tx-sender gov-id)
        )
        (ok true)
    )
    (map-set employees next-id
      {
        gov-id: gov-id,
        name: name,
        email: email,
        agency: agency,
        dob: dob,
        role: role,
        doc-hash: doc-hash,
        clearance: clearance,
        department: department,
        verified: false,
        timestamp: block-height
      }
    )
    (map-set employees-by-gov-id gov-id next-id)
    (map-set employees-by-email email next-id)
    (var-set next-employee-id (+ next-id u1))
    (print { event: "employee-registered", id: next-id, gov-id: gov-id })
    (ok next-id)
  )
)
(define-public (verify-employee (emp-id uint))
  (let ((emp (map-get? employees emp-id)))
    (match emp
      e
        (begin
          (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-VERIFICATION-STATUS))
          (let ((auth (unwrap! (var-get authority-contract) (err ERR-INVALID-UPDATE))))
            (try! (contract-call? auth confirm-verification emp-id))
          )
          (map-set employees emp-id
            {
              gov-id: (get gov-id e),
              name: (get name e),
              email: (get email e),
              agency: (get agency e),
              dob: (get dob e),
              role: (get role e),
              doc-hash: (get doc-hash e),
              clearance: (get clearance e),
              department: (get department e),
              verified: true,
              timestamp: block-height
            }
          )
          (print { event: "employee-verified", id: emp-id })
          (ok true)
        )
      (err ERR-EMPLOYEE-NOT-FOUND)
    )
  )
)
(define-public (update-employee
  (emp-id uint)
  (update-name (string-utf8 100))
  (update-email (string-ascii 100))
  (update-role (string-ascii 50))
)
  (let ((emp (map-get? employees emp-id)))
    (match emp
      e
        (begin
          (asserts! (is-eq tx-sender (get gov-id e)) (err ERR-NOT-EMPLOYEE))
          (try! (validate-name update-name))
          (try! (validate-email update-email))
          (try! (validate-role update-role))
          (asserts! (is-none (map-get? employees-by-email update-email)) (err ERR-EMPLOYEE-ALREADY-REGISTERED))
          (map-set employees emp-id
            {
              gov-id: (get gov-id e),
              name: update-name,
              email: update-email,
              agency: (get agency e),
              dob: (get dob e),
              role: update-role,
              doc-hash: (get doc-hash e),
              clearance: (get clearance e),
              department: (get department e),
              verified: (get verified e),
              timestamp: block-height
            }
          )
          (map-set employees-by-email (get email e) none)
          (map-set employees-by-email update-email emp-id)
          (map-set updates emp-id
            {
              update-name: update-name,
              update-email: update-email,
              update-role: update-role,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "employee-updated", id: emp-id })
          (ok true)
        )
      (err ERR-EMPLOYEE-NOT-FOUND)
    )
  )
)
(define-public (deactivate-employee (emp-id uint))
  (let ((emp (map-get? employees emp-id)))
    (match emp
      e
        (begin
          (asserts! (is-eq tx-sender (get gov-id e)) (err ERR-NOT-EMPLOYEE))
          (map-set employees emp-id
            {
              gov-id: (get gov-id e),
              name: (get name e),
              email: (get email e),
              agency: (get agency e),
              dob: (get dob e),
              role: (get role e),
              doc-hash: (get doc-hash e),
              clearance: (get clearance e),
              department: (get department e),
              verified: false,
              timestamp: (get timestamp e)
            }
          )
          (print { event: "employee-deactivated", id: emp-id })
          (ok true)
        )
      (err ERR-EMPLOYEE-NOT-FOUND)
    )
  )
)