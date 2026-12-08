CREATE TABLE IF NOT EXISTS claim_reports (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  claim_json TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('SUPPORTED', 'CONTRADICTED', 'PARTIALLY_SUPPORTED', 'UNVERIFIABLE', 'AMBIGUOUS', 'STALE')),
  evidence_json TEXT NOT NULL,
  methodology_version TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claim_reports_created_at ON claim_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claim_reports_verdict ON claim_reports(verdict);
