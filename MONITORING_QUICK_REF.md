# Daily User Monitoring - Quick Reference

## Log Events Added

| Event | Endpoint | Tracks | Example |
|-------|----------|--------|---------|
| `signin` | POST /api/auth/callback | User login | `event=signin user_id=abc123 email=user@example.com` |
| `report_created` | POST /api/analyze | Resume upload | `event=report_created report_id=xyz789 candidate="John Doe"` |
| `report_analyzed` | POST /api/analyze | AI analysis | `event=report_analyzed provider=azure_openai ats_score=75` |
| `resume_editor_opened` | GET /api/resumes/{id} | Editor access | `event=resume_editor_opened source=standalone` |
| `resume_saved` | PUT /api/resumes/{id} | Resume edit | `event=resume_saved sections_modified=3` |
| `job_guidance_requested` | POST /api/resumes/{id}/job-guidance | ATS tailoring | `event=job_guidance_requested job_source=url ats_score=82` |
| `pdf_generated` | POST /api/resumes/{id}/pdf | PDF download | `event=pdf_generated page_count=2` |
| `suggestion_applied` | (tracked in frontend decisions) | Suggestion adoption | `event=suggestion_applied section=skills type=addition` |

---

## Quick Monitoring Commands

### Count Today's Active Users
```bash
grep "user_event" logs/app.log | awk -F'user_id=' '{print $2}' | awk '{print $1}' | sort | uniq | wc -l
```

### Count Feature Usage
```bash
# Job guidance (ATS Tailoring) requests
grep "job_guidance_requested" logs/app.log | wc -l

# PDF generations
grep "pdf_generated" logs/app.log | wc -l

# Report analysis runs
grep "report_analyzed" logs/app.log | wc -l
```

### Get Conversion Metrics
```bash
# Reports → PDFs conversion rate
REPORTS=$(grep "report_created" logs/app.log | wc -l)
PDFS=$(grep "pdf_generated" logs/app.log | wc -l)
echo "Conversion: $(echo "scale=1; $PDFS * 100 / $REPORTS" | bc)%"
```

### AI Performance
```bash
# Average ATS score
grep "report_analyzed" logs/app.log | \
  awk -F'ats_score=' '{print $2}' | awk '{print $1}' | \
  awk '{sum+=$1; n++} END {print "Avg:", sum/n}'

# AI provider usage
grep "report_analyzed" logs/app.log | \
  grep -o "provider=[^ ]*" | sort | uniq -c
```

---

## Real-time Monitoring Examples

### Daily DAU Report (run daily at midnight)
```bash
#!/bin/bash
DATE=$(date +%Y-%m-%d)
DAU=$(grep "$DATE" logs/app.log | grep "user_event" | \
  awk -F'user_id=' '{print $2}' | awk '{print $1}' | sort | uniq | wc -l)
echo "$DATE: $DAU daily active users" >> dau_report.txt
```

### Feature Usage Hourly Alert
```bash
#!/bin/bash
HOUR_AGO=$(date -d '1 hour ago' '+%Y-%m-%dT%H')
JOB_GUIDANCE=$(grep "$HOUR_AGO" logs/app.log | grep "job_guidance_requested" | wc -l)
if [ $JOB_GUIDANCE -gt 10 ]; then
  echo "ALERT: $JOB_GUIDANCE job guidance requests in last hour"
fi
```

### AI Performance Dashboard
```bash
#!/bin/bash
echo "=== ATS Score Distribution ==="
grep "report_analyzed" logs/app.log | \
  awk -F'ats_score=' '{print $2}' | awk '{print $1}' | \
  awk '{
    if ($1 >= 80) bucket="80-100"; 
    else if ($1 >= 60) bucket="60-80";
    else bucket="<60";
    count[bucket]++
  } END {
    for (b in count) print b": "count[b]
  }'
```

---

## Key Metrics to Track

### Daily
- **DAU** - Unique users per day
- **Reports Created** - Total analysis requests
- **PDFs Generated** - Feature adoption
- **ATS Tailoring Requests** - Advanced feature usage

### Weekly
- **User Retention** - % returning users
- **Feature Adoption** - % DAU using each feature
- **Average ATS Score** - Content quality
- **Provider Performance** - AI model metrics

### Monthly
- **MoM Growth** - DAU trend
- **Feature Trends** - Which features growing
- **Cost Optimization** - AI provider costs
- **User Segments** - Different usage patterns

---

## Integration with BI Tools

### Send Logs to Data Warehouse
```python
# Example: Send to BigQuery daily
from google.cloud import bigquery
import json

client = bigquery.Client()
table_id = "project.dataset.resumeiq_events"

events = []
with open('logs/app.log') as f:
    for line in f:
        if 'user_event' in line:
            events.append(parse_event(line))

errors = client.insert_rows_json(table_id, events)
```

### SQL Queries for Analytics
```sql
-- Daily active users over time
SELECT 
  DATE(TIMESTAMP(timestamp)) as date,
  COUNT(DISTINCT user_id) as dau
FROM resumeiq_events
GROUP BY date
ORDER BY date DESC;

-- Feature adoption
SELECT
  event_type,
  COUNT(*) as count,
  COUNT(DISTINCT user_id) as unique_users,
  ROUND(100.0 * COUNT(DISTINCT user_id) / (SELECT COUNT(DISTINCT user_id) FROM resumeiq_events WHERE DATE(TIMESTAMP(timestamp)) = CURRENT_DATE()), 1) as adoption_rate
FROM resumeiq_events
WHERE DATE(TIMESTAMP(timestamp)) = CURRENT_DATE()
GROUP BY event_type
ORDER BY count DESC;
```

---

## Files Modified

✅ **Created:** `backend/app/services/user_analytics.py` - Analytics tracker class  
✅ **Modified:** `backend/app/api/routes_analysis.py` - Added report analytics  
✅ **Modified:** `backend/app/api/routes_resume.py` - Added resume editor analytics  
✅ **Test Status:** All 115 backend tests passing  
✅ **No Breaking Changes** - Non-fatal telemetry (wrapped in try-except)

---

## Deployment Checklist

- [ ] Merge PR with analytics changes
- [ ] Verify backend tests pass (115/115)
- [ ] Set APPLICATIONINSIGHTS_CONNECTION_STRING in production
- [ ] Deploy to Container Apps
- [ ] Verify logs appear in Application Insights
- [ ] Create Kibana dashboard for DAU
- [ ] Set up daily DAU report email
- [ ] Monitor AI provider metrics for first week
- [ ] Add billing alerts based on usage

---

## Support & Troubleshooting

**Issue:** No logs appearing  
**Fix:** Check logging level is INFO in `app/main.py`, verify event name matches

**Issue:** Missing user_id  
**Fix:** Event must be inside authenticated endpoint with `require_current_auth_context`

**Issue:** Performance impact  
**Fix:** All tracking is non-blocking, wrapped in try-except blocks

---

## Example Daily Report

```
╔════════════════════════════════════════════════════════════╗
║          ResumeIQ Daily Analytics Report                  ║
║                  2026-07-20                               ║
╠════════════════════════════════════════════════════════════╣
║ Daily Active Users (DAU):            42 users            ║
║ New Reports Analyzed:                38 reports          ║
║ Resumes Edited:                      28 (67% of DAU)     ║
║ PDFs Generated:                      15 (36% of DAU)     ║
║ Job Guidance (ATS Tailoring):        12 (29% of DAU)     ║
║                                                            ║
║ Average ATS Score:                   72.4/100            ║
║ AI Provider Success Rate:            98.2%               ║
║                                                            ║
║ Conversion Rate (Reports → PDFs):    39.5%               ║
║ Feature Adoption (Editor):           66.7%               ║
║                                                            ║
║ Top Event:                           job_guidance_req    ║
║ Top Source:                          URL (67%)           ║
╚════════════════════════════════════════════════════════════╝
```
