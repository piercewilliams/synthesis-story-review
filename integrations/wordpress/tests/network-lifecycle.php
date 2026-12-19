<?php
// Exercise the packaged hooks without a live database. A network may span more than one page of sites.
if ( PHP_SAPI !== 'cli' ) { exit( 1 ); }
define( 'ABSPATH', __DIR__ . '/' );
define( 'HOUR_IN_SECONDS', 3600 );
$site = 1;
$stack = array();
$timers = array_fill_keys( range( 1, 104 ), true );
$timers[101] = false; // No reviews yet.
function expect_network( $ok, $message ) {
    if ( ! $ok ) { throw new RuntimeException( $message ); }
}
function register_activation_hook( $file, $callback ) { $GLOBALS['activate'] = $callback; }
function register_deactivation_hook( $file, $callback ) { $GLOBALS['deactivate'] = $callback; }
function add_action( $hook, $callback ) {}
function is_multisite() { return true; }
function get_current_network_id() { return 7; }
function get_current_blog_id() { return $GLOBALS['site']; }
function plugin_basename( $file ) { return 'synthesis-story-review/' . basename( $file ); }
function get_sites( $args ) {
    expect_network( $args['network_id'] === 7 && $args['fields'] === 'ids' && $args['number'] > 0, 'Scope and page the network query.' );
    return array_slice( range( 1, 103 ), $args['offset'], $args['number'] );
}
function wp_is_site_initialized( $id ) { return 102 !== $id; }
function switch_to_blog( $id ) {
    global $site, $stack;
    expect_network( wp_is_site_initialized( $id ), 'Skipped a site without tables.' );
    $stack[] = $site;
    $site = $id;
}
function restore_current_blog() { $GLOBALS['site'] = array_pop( $GLOBALS['stack'] ); }
function get_option( $name, $fallback = false ) {
    if ( 'active_plugins' === $name ) {
        return 3 === get_current_blog_id() ? array( 'synthesis-story-review/synthesis-story-review.php' ) : array();
    }
    if ( 'synthesis_story_review_ledger_version' === $name && 101 !== get_current_blog_id() ) { return '2'; }
    return $fallback;
}
function wp_next_scheduled( $hook ) {
    expect_network( 'synthesis_story_review_expire' === $hook, 'Unexpected hook queried.' );
    return $GLOBALS['timers'][ get_current_blog_id() ];
}
function wp_schedule_event( $when, $interval, $hook ) {
    expect_network( 'hourly' === $interval && ! wp_next_scheduled( $hook ), 'Schedule just one cleanup.' );
    $GLOBALS['timers'][ get_current_blog_id() ] = true;
}
function wp_clear_scheduled_hook( $hook ) {
    expect_network( 'synthesis_story_review_expire' === $hook, 'Unexpected hook cleared.' );
    $GLOBALS['timers'][ get_current_blog_id() ] = false;
}
require $argv[1] . '/synthesis-story-review.php';
$initial = $timers;
$deactivate( false );
expect_network( ! $timers[1] && $timers[2], 'Local deactivation must affect only this site.' );
$timers = $initial;
$deactivate( true );
expect_network( ! $timers[1] && ! $timers[2] && ! $timers[103], 'Clear network schedules on all pages.' );
expect_network( $timers[3] && $timers[102] && $timers[104], 'Leave locally active, uninitialized and unrelated sites alone.' );
expect_network( 1 === $site && ! $stack, 'Restore the originating site.' );
$activate( true );
$activate( true );
expect_network( $initial === $timers && 1 === $site && ! $stack, 'Reactivate only initialized ledgers without duplicate timers.' );
