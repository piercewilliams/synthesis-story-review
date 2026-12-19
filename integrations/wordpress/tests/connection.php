<?php
// Test the settings used on the editor screen without a site, credentials or provider calls.
namespace WordPress\AiClient {
    final class AiClient {
        public static $ids = array();
        public static $broken = false;
        public static function defaultRegistry() {
            if ( self::$broken ) {
                throw new \RuntimeException( 'Fixture registration error' );
            }
            return new self();
        }
        public function getRegisteredProviderIds() { return self::$ids; }
    }
}
namespace Synthesis\StoryReview {
    function getenv( $name ) { return $GLOBALS['token']; }
}
namespace {
    use WordPress\AiClient\AiClient;
    if ( PHP_SAPI !== 'cli' ) { exit( 1 ); }
    define( 'ABSPATH', __DIR__ . '/' );
    function register_activation_hook() {}
    function register_deactivation_hook() {}
    function add_action() {}
    function wp_parse_args( $s, $defaults ) { return $s + $defaults; }
    function get_option( $name, $default ) { return $GLOBALS['stored']; }
    function wp_get_current_user() { return (object) array( 'roles'=>array( 'author' ) ); }
    function wp_roles() { return (object) array( 'roles'=>array( 'administrator'=>array(), 'author'=>array() ) ); }
    function wp_supports_ai() { return $GLOBALS['ai']; }
    function current_user_can( $cap ) { return $cap !== 'manage_options' || $GLOBALS['admin']; }
    function wp_parse_url( $url, $component = -1 ) { return parse_url( $url, $component ); }
    function plugins_url() { return 'https://site.example.test/'; }
    function admin_url( $path ) { return 'https://site.example.test/wp-admin/'.$path; }
    function __( $s ) { return $s; }
    function wp_enqueue_script() {}
    function wp_enqueue_script_module() {}
    function wp_enqueue_style() {}
    function wp_json_encode( $x, $flags = 0 ) { return json_encode( $x, $flags ); }
    function wp_add_inline_script( $name, $code ) {
        $GLOBALS['boot'] = json_decode( trim( explode( '=', $code, 2 )[1], " ;" ), true );
    }
    function verify( $ok, $why ) {
        if ( ! $ok ) { throw new RuntimeException( $why ); }
    }
    function editor( $enabled, $label ) {
        global $boot, $admin;
        $boot = null;
        \Synthesis\StoryReview\load_editor();
        verify( is_array($boot) && $boot['enabled'] === $enabled, $label );
        verify( (bool) $boot['adminUrl'] === $admin, 'Settings link needs an administrator.' );
        verify( $enabled ? $boot['availability'] === '' : strlen( $boot['availability'] ) > 12, $label.' needs an explanation.' );
        if ( ! $enabled ) {
            verify( $boot['destination'] === '' && $boot['retention'] === '', 'Practice should not show a stale destination.' );
            verify( empty( $boot['connection'] ), 'Practice cannot authorize a live request.' );
        } else {
            verify( ! empty( $boot['connection'] ) && is_string( $boot['connection'] ), 'A live editor must identify the displayed connection.' );
        }
        verify( strpos( json_encode($boot), 'fixture-secret' ) === false, 'Keep the secret on the server.' );
        return $boot['availability'];
    }
    require $argv[1].'/synthesis-story-review.php';
    $ai = true;
    $admin = false;
    $token = false;
    $stored = array( 'mode'=>'native', 'provider'=>'example', 'model'=>'fictional' );
    $missing = editor( false, 'A removed connector must stop the submission form before a post can leave the editor.' );
    AiClient::$broken = true;
    editor( false, 'A failed registry must leave practice available.' );
    AiClient::$broken = false;
    AiClient::$ids = array('example');
    editor( true, 'Registered provider with a selected model' );
    $initial = $boot['connection'];
    $stored['model'] = 'different';
    editor( true, 'Changed model' );
    verify( $boot['connection'] !== $initial, 'A different model deserves a fresh choice.' );
    $stored['model'] = 'fictional';
    $stored['daily'] = 27;
    editor( true, 'New site limit' );
    verify( $boot['connection'] === $initial, 'A limit change is independent of the reviewer.' );
    $stored['model'] = '  ';
    editor( false, 'Missing model' );
    $stored['model'] = 'fictional';
    $stored['roles'] = array('administrator');
    $role = editor( false, 'Role excluded' );
    $stored['roles'] = array('author');
    $ai = false;
    $off = editor( false, 'Site AI disabled' );
    $ai = true;
    $stored = array( 'mode'=>'private','service'=>'https://publisher.example.test','retention'=>'Saved privately' );
    editor( false, 'Missing private credential' );
    $token = 'fixture-secret';
    AiClient::$broken = true;
    editor( true, 'Publisher route must work without the WordPress provider registry' );
    $publisher = $boot['connection'];
    $stored['service'] .= '/another-edition';
    editor( true, 'A different edition on the same host' );
    verify( $publisher !== $boot['connection'] && strpos( json_encode( $boot ), 'another-edition' ) === false, 'Distinguish paths without exposing private routing.' );
    $edition = $boot['connection'];
    $stored['retention'] = 'An updated retention policy.';
    editor( true, 'A new retention policy' );
    verify( $edition !== $boot['connection'], 'The writer should see updated retention terms.' );
    $stored['retention'] = '';
    editor( false, 'Missing notice' );
    $stored['retention'] = 'Saved privately';
    $stored['service'] = 'http://publisher.example.test';
    editor( false, 'Invalid service' );
    $stored = array( 'mode'=>'demo' );
    $demo = editor( false, 'Saved example' );
    verify( count(array_unique(array($role,$off,$missing,$demo))) === 4, 'Explain the specific path to help.' );
    $admin = true;
    $stored = array( 'mode'=>'native', 'provider'=>'example', 'model'=>'fictional' );
    editor( false, 'Settings link for administrator' );
    $settings = \Synthesis\StoryReview\settings();
    verify( false !== strpos( \Synthesis\StoryReview\setup_message( $settings, array() ), 'connector' ), 'Explain missing connector.' );
    $settings['roles'] = array( 'removed-role' );
    verify( false !== strpos( \Synthesis\StoryReview\setup_message( $settings, array('example') ), 'No current role' ), 'Flag removed roles.' );
    $settings['roles'] = array( 'author' );
    verify( false !== strpos( \Synthesis\StoryReview\setup_message( $settings, array('example') ), 'may incur a charge' ), 'Distinguish configuration from testing a live review.' );
}
