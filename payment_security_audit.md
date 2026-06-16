# SellSnap Payment Workflow Security Audit

This document reviews the security posture, integrity controls, and logic of the SellSnap payment workflow. It details potential vulnerabilities, logical flaws, and provides actionable recommendations to align the system with the rules set out in [security.md](file:///c:/Users/colli/Desktop/SellSnap/RULE%5Bsecurity.md%5D) and [architecture.md](file:///c:/Users/colli/Desktop/SellSnap/RULE%5Barchitecture.md%5D).

---

## Overall Security Rating: **C+ (Medium Risk)**

### Why this rating?
- **Strengths:** 
  - The implementation enforces **server-side verification** of payments via the Flutterwave API rather than trusting client-side responses.
  - The webhook endpoint implements a **signature check** (`verif-hash`) against a secret hash.
  - Money is stored correctly as **integers in minor units (kobo)**, eliminating rounding errors.
  - Database-level **unique constraints** prevent duplicate payment entries.
- **Weaknesses:**
  - **No transaction reference cross-checking:** The system verifies the payment's validity with Flutterwave but fails to verify if the payment was made for *this specific order*, creating a high-severity bypass vulnerability.
  - **No currency verification:** Mismatches between NGN and other foreign currencies (USD, GHS) are not checked, which could allow payment in lower-valued currencies.
  - **Test-mode amount verification bug:** Mock payments fail verification because they return `0` amount paid, preventing testing of paid orders.

---

## Identified Vulnerabilities & Logical Flaws

### 1. [CRITICAL] Missing Transaction Reference (`txRef`) Cross-Checking
* **Location:** [payments.ts](file:///c:/Users/colli/Desktop/SellSnap/src/lib/payments.ts#L23-L88)
* **Description:** 
  When verifying a payment in `verifyAndProcessPayment`, the server calls Flutterwave's verify API with a `transactionId`. Flutterwave returns details about the transaction, including its `tx_ref` (which should match the order's `transactionReference`). 
  
  However, the server **never compares** `verification.txRef` against the database's `order.transactionReference`.
* **Impact:** 
  An attacker can spoof payments by reusing a successful `transactionId` from a previous transaction (either for a different product or an order they paid for). As long as the amount is equal or higher and the `gatewayReference` (unique constraint) has not been recorded in the database yet, they can apply that transaction to verify and mark a completely different, unpaid order as `paid`.
* **Remediation:**
  Add a strict equality check inside `verifyAndProcessPayment` to ensure that the verified transaction reference matches the order's expected reference.

  ```typescript
  if (verification.txRef !== order.transactionReference) {
    logPaymentEvent('verification_failed', {
      orderId,
      message: `Transaction reference mismatch: expected ${order.transactionReference}, got ${verification.txRef}`,
      metadata: { expected: order.transactionReference, received: verification.txRef, transactionId }
    });
    return { success: false, error: 'Transaction reference mismatch' };
  }
  ```

---

### 2. [HIGH] Missing Currency Verification
* **Location:** [payments.ts](file:///c:/Users/colli/Desktop/SellSnap/src/lib/payments.ts#L23-L88)
* **Description:**
  Flutterwave returns the transaction currency (e.g., `NGN`, `USD`, `GHS`) in the verification payload. The system never verifies that the currency is `NGN`.
* **Impact:**
  If the merchant account accepts multi-currency payments, a buyer could theoretically complete a checkout expected to be in Nigerian Naira (`NGN`) by paying the same numerical amount in a lower-valued currency (e.g. `1,000` Ugandan Shillings `UGX` instead of `1,000` Nigerian Naira `NGN`). The system would accept this since `1,000 >= 1,000` satisfies the amount check.
* **Remediation:**
  Verify that the verified currency matches the expected currency (always `NGN` for v1).

  ```typescript
  if (verification.currency !== 'NGN') {
    logPaymentEvent('verification_failed', {
      orderId,
      message: `Currency mismatch: expected NGN, got ${verification.currency}`,
      metadata: { expected: 'NGN', received: verification.currency, transactionId }
    });
    return { success: false, error: 'Invalid currency' };
  }
  ```

---

### 3. [MEDIUM] Mock Mode Amount Verification Bug (Functional Flaw)
* **Location:** [flutterwave.ts](file:///c:/Users/colli/Desktop/SellSnap/src/lib/flutterwave.ts#L109-L124) and [payments.ts](file:///c:/Users/colli/Desktop/SellSnap/src/lib/payments.ts#L71-L88)
* **Description:**
  In `verifyPayment` (for mock test-key mode), the function returns:
  ```typescript
  return {
    ok: true,
    status: 'successful',
    txRef: transactionId,
    amountPaid: 0, // <-- Set to 0
    currency: 'NGN',
    flwRef: `mock_flw_${transactionId}`,
  };
  ```
  However, in `verifyAndProcessPayment`, the code checks:
  ```typescript
  if (amountPaidKobo < order.amount) { ... return { success: false, error: ... } }
  ```
  Since `amountPaid` is mocked to `0`, the amount check will **always fail** for any mock transaction where the product price is greater than `0`.
* **Impact:**
  Developers cannot successfully complete mock checkouts during development or testing, which pushes them to disable or comment out security checks locally, increasing the risk of shipping a bypass to production.
* **Remediation:**
  Pass the actual order amount during mock initialization, or encode the expected amount in the mock `transactionId` (e.g., `mock_tx_{amount}_{timestamp}`) so `verifyPayment` can parse it and return the correct mocked amount.

---

### 4. [LOW] Timing Attack Vulnerability in Webhook Signature
* **Location:** [route.ts](file:///c:/Users/colli/Desktop/SellSnap/src/app/api/webhooks/flutterwave/route.ts#L13-L16)
* **Description:**
  The webhook endpoint uses a simple string inequality check to verify the signature header:
  ```typescript
  if (!signature || signature !== process.env.FLW_SECRET_HASH)
  ```
* **Impact:**
  Standard string comparisons (`!==`) return as soon as a mismatch is found, leaking timing information. An attacker could potentially reconstruct the `FLW_SECRET_HASH` character by character through differential timing analysis.
* **Remediation:**
  Use Node's `crypto.timingSafeEqual` to perform a constant-time comparison.

  ```typescript
  import crypto from 'crypto';

  function safeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }
  ```

---

### 5. [LOW] Webhook and Callback Concurrency / Unhandled Error
* **Location:** [payments.ts](file:///c:/Users/colli/Desktop/SellSnap/src/lib/payments.ts#L90-L104)
* **Description:**
  If the Flutterwave webhook and the redirect callback trigger at the exact same instant, both will check `order.status` as `pending`. Both will then call the Prisma transaction:
  ```typescript
  await db.$transaction([
    db.order.update(...),
    db.payment.create(...) // gatewayReference is unique
  ]);
  ```
  One of them will succeed. The other will fail with a Prisma unique constraint violation on `gatewayReference` (P2002).
* **Impact:**
  While this successfully prevents double-payments/double-recording (due to database constraints), the second request will crash with an unhandled 500 error instead of resolving gracefully with a `200 Already Processed`.
* **Remediation:**
  Wrap the transaction in a try-catch block to specifically handle database unique constraint conflicts and return a success payload if the order is already marked as paid.

  ```typescript
  try {
    await db.$transaction([ ... ]);
  } catch (error: any) {
    if (error.code === 'P2002') {
      // Already marked paid by a concurrent request
      return { success: true };
    }
    throw error;
  }
  ```

---

## Recommended Security Implementation Plan

To secure the payment workflow, update the verification logic in `verifyAndProcessPayment` to include both **transaction reference alignment** and **currency checking**. Additionally, improve the test suite mock handler to allow realistic simulation of success.
