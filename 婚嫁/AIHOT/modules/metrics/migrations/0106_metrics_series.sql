-- 婚嫁指标层：一个指标、一年、一个地区一行。caliber 写口径（读图的人要知道数怎么来的），
-- is_estimate 分开普查值、估算值与快报值。
CREATE TABLE metrics_series (
  metric_key  text    NOT NULL,
  period      integer NOT NULL,
  region      text    NOT NULL DEFAULT '全国',
  value       numeric NOT NULL,
  unit        text    NOT NULL,
  caliber     text    NOT NULL,
  source_name text    NOT NULL,
  source_url  text,
  is_estimate boolean NOT NULL DEFAULT false,
  note        text,
  PRIMARY KEY (metric_key, period, region)
);
