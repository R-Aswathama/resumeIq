/*
  ResumeIQ product analytics and telemetry queries

  PostgreSQL server:
    resumeiq-prod-postgres-central-rs.postgres.database.azure.com

  Optional firewall setup from the repository root:
    ./scripts/whitelist-my-ip.sh

  Usage:
    1. Run the PostgreSQL queries in a read-only SQL client.
    2. Run the KQL queries in the Azure Log Analytics workspace connected to
       the production Container App environment.

  Privacy and accuracy:
    - Prefer aggregate queries for dashboards and reports.
    - Do not use SELECT * on users, analyses, or feedback_submissions in
      routine telemetry work. Those tables can contain names, contact details,
      resume text, job details, and feedback messages.
    - guest_activity_events stores anonymous activity counts, not unique guest
      people. Never describe those event counts as unique anonymous users.
    - auth_sessions.issued_at measures new sessions or sign-ins. It is not a
      true DAU measure because last_used_at is not currently updated on every
      authenticated request.
    - Dates below use Asia/Kolkata for product-facing daily reporting.
*/


/* ========================================================================== */
/* PostgreSQL: executive product snapshot                                     */
/* ========================================================================== */

SELECT
  (SELECT COUNT(*)
   FROM users
   WHERE deleted_at IS NULL) AS signed_in_users,

  (SELECT COUNT(*)
   FROM analyses
   WHERE user_id IS NOT NULL) AS signed_in_analyses,

  (SELECT COUNT(*)
   FROM guest_activity_events
   WHERE event_type = 'report_analyzed') AS guest_analyses,

  (SELECT COUNT(*)
   FROM guest_activity_events) AS guest_actions,

  (SELECT COUNT(*)
   FROM feedback_submissions) AS direct_feedback,

  (SELECT COUNT(*)
   FROM suggestion_feedback) AS suggestion_feedback,

  (SELECT COUNT(*)
   FROM report_share_links) AS reports_shared;


/* ========================================================================== */
/* PostgreSQL: current-month product metrics                                  */
/* ========================================================================== */

WITH bounds AS (
  SELECT
    date_trunc(
      'month',
      CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata'
    ) AT TIME ZONE 'Asia/Kolkata' AS start_at,
    CURRENT_TIMESTAMP AS end_at
)
SELECT
  (SELECT COUNT(*)
   FROM users u, bounds b
   WHERE u.created_at >= b.start_at
     AND u.created_at < b.end_at
     AND u.deleted_at IS NULL) AS new_accounts,

  (SELECT COUNT(DISTINCT s.user_id)
   FROM auth_sessions s, bounds b
   WHERE s.issued_at >= b.start_at
     AND s.issued_at < b.end_at) AS signed_in_users,

  (SELECT COUNT(*)
   FROM analyses a, bounds b
   WHERE a.user_id IS NOT NULL
     AND a.created_at >= b.start_at
     AND a.created_at < b.end_at) AS signed_in_analyses,

  (SELECT COUNT(*)
   FROM guest_activity_events g, bounds b
   WHERE g.event_type = 'report_analyzed'
     AND g.created_at >= b.start_at
     AND g.created_at < b.end_at) AS guest_analyses,

  (SELECT COUNT(*)
   FROM guest_activity_events g, bounds b
   WHERE g.created_at >= b.start_at
     AND g.created_at < b.end_at) AS guest_actions,

  (SELECT COUNT(*)
   FROM feedback_submissions f, bounds b
   WHERE f.created_at >= b.start_at
     AND f.created_at < b.end_at) AS direct_feedback,

  (SELECT COUNT(*)
   FROM suggestion_feedback sf, bounds b
   WHERE sf.created_at >= b.start_at
     AND sf.created_at < b.end_at) AS suggestion_feedback;


/* ========================================================================== */
/* PostgreSQL: daily sign-ins and guest analyses                              */
/*                                                                            */
/* This reports daily sign-ins, not true DAU. See the telemetry limitation    */
/* in the header and the KQL activity query below.                            */
/* ========================================================================== */

WITH signed_in AS (
  SELECT
    DATE(issued_at AT TIME ZONE 'Asia/Kolkata') AS activity_date,
    COUNT(DISTINCT user_id) AS signed_in_signins
  FROM auth_sessions
  GROUP BY 1
), guest AS (
  SELECT
    DATE(created_at AT TIME ZONE 'Asia/Kolkata') AS activity_date,
    COUNT(*) AS guest_analyses
  FROM guest_activity_events
  WHERE event_type = 'report_analyzed'
  GROUP BY 1
)
SELECT
  COALESCE(s.activity_date, g.activity_date) AS activity_date,
  COALESCE(s.signed_in_signins, 0) AS signed_in_signins,
  COALESCE(g.guest_analyses, 0) AS guest_analyses,
  COALESCE(s.signed_in_signins, 0) + COALESCE(g.guest_analyses, 0)
    AS total_activity
FROM signed_in s
FULL OUTER JOIN guest g ON g.activity_date = s.activity_date
ORDER BY activity_date DESC;


/* ========================================================================== */
/* PostgreSQL: daily guest activity breakdown                                */
/* ========================================================================== */

SELECT
  DATE(created_at AT TIME ZONE 'Asia/Kolkata') AS activity_date,
  event_type,
  COUNT(*) AS total_count
FROM guest_activity_events
GROUP BY 1, 2
ORDER BY activity_date DESC, event_type;


/* ========================================================================== */
/* PostgreSQL: direct feedback summary                                        */
/* ========================================================================== */

SELECT
  COUNT(*) AS total_submissions,
  COUNT(*) FILTER (WHERE user_id IS NOT NULL) AS signed_in_submissions,
  COUNT(*) FILTER (WHERE user_id IS NULL) AS guest_submissions
FROM feedback_submissions;

SELECT
  category,
  COUNT(*) AS total_feedback
FROM feedback_submissions
GROUP BY category
ORDER BY total_feedback DESC;


/* ========================================================================== */
/* PostgreSQL: AI suggestion engagement                                      */
/* ========================================================================== */

SELECT
  action,
  COUNT(*) AS total_actions,
  COUNT(DISTINCT user_id) AS unique_users
FROM suggestion_feedback
GROUP BY action
ORDER BY total_actions DESC;


/* ========================================================================== */
/* PostgreSQL: report sharing                                                 */
/* ========================================================================== */

SELECT
  COUNT(*) AS total_links,
  COUNT(*) FILTER (WHERE revoked_at IS NOT NULL) AS revoked_links,
  COUNT(*) FILTER (
    WHERE revoked_at IS NULL
      AND expires_at >= CURRENT_TIMESTAMP
  ) AS active_links,
  COUNT(*) FILTER (
    WHERE revoked_at IS NULL
      AND expires_at < CURRENT_TIMESTAMP
  ) AS expired_links
FROM report_share_links;


/* ========================================================================== */
/* PostgreSQL: safe report ownership summary                                  */
/* ========================================================================== */

SELECT
  CASE WHEN user_id IS NULL THEN 'guest_or_legacy' ELSE 'signed_in' END
    AS ownership_type,
  COUNT(*) AS report_count
FROM analyses
GROUP BY 1
ORDER BY 1;


/* ========================================================================== */
/* PostgreSQL: signed-in report activity by month                            */
/* ========================================================================== */

SELECT
  DATE_TRUNC(
    'month',
    created_at AT TIME ZONE 'Asia/Kolkata'
  )::date AS activity_month,
  COUNT(*) AS signed_in_reports,
  COUNT(DISTINCT user_id) AS unique_signed_in_users,
  ROUND(AVG(overall_match)::numeric, 1) AS average_match_score
FROM analyses
WHERE user_id IS NOT NULL
GROUP BY 1
ORDER BY activity_month DESC;


/* ========================================================================== */
/* Azure Log Analytics KQL: feature events                                    */
/*                                                                            */
/* Run in the workspace connected to the production Container App.            */
/* ========================================================================== */

-- ContainerAppConsoleLogs_CL
-- | where TimeGenerated > ago(30d)
-- | where ContainerAppName_s == "resumeiq-app-cglvcn"
-- | where Log_s has "user_event"
-- | extend
--     event = extract(@"event=([^\s]+)", 1, Log_s),
--     user_id = extract(@"user_id=([^\s]+)", 1, Log_s)
-- | summarize
--     event_count = count(),
--     unique_signed_in_users = dcountif(user_id, isnotempty(user_id))
--   by bin(TimeGenerated, 1d), event
-- | order by TimeGenerated desc, event asc


/* ========================================================================== */
/* Azure Log Analytics KQL: anonymous guest event logs                        */
/* ========================================================================== */

-- ContainerAppConsoleLogs_CL
-- | where TimeGenerated > ago(30d)
-- | where ContainerAppName_s == "resumeiq-app-cglvcn"
-- | where Log_s has "user_event"
-- | extend event = extract(@"event=([^\s]+)", 1, Log_s)
-- | where event startswith "guest_"
-- | summarize guest_event_count = count()
--   by bin(TimeGenerated, 1d), event
-- | order by TimeGenerated desc, event asc


/* ========================================================================== */
/* Azure Log Analytics KQL: API request health                                */
/* ========================================================================== */

-- ContainerAppConsoleLogs_CL
-- | where TimeGenerated > ago(30d)
-- | where ContainerAppName_s == "resumeiq-app-cglvcn"
-- | where Log_s has "[resumeiq.request]"
-- | extend
--     path = extract(@"path=([^\s]+)", 1, Log_s),
--     status = toint(extract(@"status=([0-9]+)", 1, Log_s))
-- | where path startswith "/api/"
-- | summarize
--     requests = count(),
--     errors = countif(status >= 400),
--     error_rate = round(100.0 * countif(status >= 400) / count(), 2)
--   by bin(TimeGenerated, 1d), path
-- | order by TimeGenerated desc, path asc


/* ========================================================================== */
/* Azure Log Analytics KQL: suggestion feedback telemetry                     */
/* ========================================================================== */

-- ContainerAppConsoleLogs_CL
-- | where TimeGenerated > ago(30d)
-- | where ContainerAppName_s == "resumeiq-app-cglvcn"
-- | where Log_s has "quality_event event=suggestion_feedback"
-- | extend action = extract(@"action=([a-z_]+)", 1, Log_s)
-- | summarize feedback_count = count()
--   by bin(TimeGenerated, 1d), action
-- | order by TimeGenerated asc, action asc


/* ========================================================================== */
/* Telemetry gap                                                              */
/*                                                                            */
/* auth_sessions.issued_at can show when sessions were created, but it does   */
/* not show every day an existing user returned. For true authenticated DAU,  */
/* add a privacy-safe activity event with: user_id, event_type, created_at.   */
/* Store no email, name, resume text, job text, or contact information.       */
/* ========================================================================== */


-- =============================================================================
-- Cross-Service Correlation Timeline (Azure Log Analytics KQL)
-- Trace one user click (X-Correlation-ID / frontend error "(Ref: <id>)") across
-- backend (resumeiq-app-cglvcn) and LaTeX renderer (resumeiq-renderer-cglvcn).
-- =============================================================================
/*
let target_correlation_id = "<CORRELATION_ID>";
ContainerAppConsoleLogs_CL
| where TimeGenerated > ago(24h)
| where ContainerAppName_s in ("resumeiq-app-cglvcn", "resumeiq-renderer-cglvcn")
| where Log_s has target_correlation_id
| extend
    correlation_id = extract(@"correlation_id=([A-Za-z0-9._-]+)", 1, Log_s),
    request_id = extract(@"request_id=([A-Za-z0-9._-]+)", 1, Log_s),
    session_id = extract(@"session_id=([A-Za-z0-9._-]+)", 1, Log_s)
| where correlation_id == target_correlation_id
| project
    TimeGenerated,
    Service = ContainerAppName_s,
    correlation_id,
    request_id,
    session_id,
    Log_s
| order by TimeGenerated asc
*/
