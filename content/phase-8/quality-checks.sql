-- SQL Server exercise using fictional rows in this query only.
-- Task: distinguish missing references from duplicate references.
-- Extend the query to include the rule owner and a recommended response.
WITH TrainingOrders AS (
    SELECT *
    FROM (VALUES
        ('TR-001', 'approved'),
        ('TR-002', 'pending'),
        ('TR-002', 'approved'),
        (NULL, 'pending')
    ) AS sample(order_reference, enrolment_status)
)
SELECT order_reference, COUNT(*) AS affected_rows,
       CASE WHEN order_reference IS NULL THEN 'Missing reference'
            ELSE 'Duplicate reference' END AS quality_issue
FROM TrainingOrders
GROUP BY order_reference
HAVING order_reference IS NULL OR COUNT(*) > 1;
