// Asset files that failed to load, counted by the view's loaders (src/view/audio.ts) and reported in the
// telemetry's asset_load_error_count (src/telemetry.ts). Its own module in S02, so the telemetry doesn't
// import the view's audio for one number.

export const loadErrors = { n: 0 };
