-- The homepage reads the same KR half-hour metrics between collector runs.
create materialized view public.youtube_home_rising_metrics as
select * from public.get_youtube_rising_metrics('KR', 0.5, null);

revoke all on public.youtube_home_rising_metrics from public, anon, authenticated;
grant select on public.youtube_home_rising_metrics to service_role;
create unique index youtube_home_rising_metrics_video_idx
  on public.youtube_home_rising_metrics (video_id);

select cron.schedule(
  'refresh-youtube-home-rising-metrics',
  '5,35 * * * *',
  'refresh materialized view concurrently public.youtube_home_rising_metrics'
);
