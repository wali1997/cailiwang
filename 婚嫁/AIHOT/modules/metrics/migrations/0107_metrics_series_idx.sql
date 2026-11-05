-- 读一条指标序列：按指标和地区取，按年份排。
CREATE INDEX CONCURRENTLY IF NOT EXISTS metrics_series_metric_region_period_idx ON metrics_series (metric_key, region, period);
