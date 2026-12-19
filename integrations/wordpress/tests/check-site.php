<?php
// WP-CLI only. Exercises a temporary draft and operation receipts on an isolated test site.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || empty( $args[0] ) ) { exit( 1 ); }
$saved = json_decode( file_get_contents( $args[0] ), true );
if ( empty( $saved['review']['fingerprint'] ) ) { \WP_CLI::error( 'Supply the installed practice fixture.' ); }
function story_review_expect( $condition, $message ) {
    if ( ! $condition ) { throw new \RuntimeException( $message ); }
}
$admins = get_users( array( 'role'=>'administrator', 'number'=>1 ) );
if ( ! $admins ) { \WP_CLI::error( 'The disposable site needs an administrator.' ); }
wp_set_current_user( $admins[0]->ID );
$post_id = wp_insert_post( array( 'post_title'=>'Fictional review workflow test', 'post_status'=>'draft', 'post_type'=>'post' ), true );
if ( is_wp_error( $post_id ) ) { \WP_CLI::error( 'Test draft could not be created.' ); }
$op = wp_generate_uuid4();
$input = $saved['input'];
$settings = array_merge( \Synthesis\StoryReview\settings(), array( 'mode'=>'private', 'service'=>'https://publisher.example.test', 'retention'=>'Fictional service for a local test.', 'daily'=>10000, 'concurrent'=>50 ) );
add_filter( 'pre_option_' . \Synthesis\StoryReview\SETTINGS, function() use( $settings ) { return $settings; } );
if ( ! defined( 'SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN' ) ) { define( 'SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN', wp_generate_password( 40, false ) ); }
$posts = array(); $ids = array(); $contacts = 0;
add_filter( 'pre_http_request', function( $pre, $options, $url ) use( $saved, &$posts, &$contacts ) {
    if ( strpos( $url, 'https://publisher.example.test/' ) !== 0 ) { return $pre; }
    ++$contacts;
    $key = get_option( \Synthesis\StoryReview\RECEIPT_KEY_OPTION );
    story_review_expect( is_string( $key ) && strlen( $key ) === 64 && strpos( serialize( $options ), $key ) === false, 'The site key must stay local.' );
    story_review_expect( $options['redirection'] === 0, 'The private credential must stay on the configured service.' );
    story_review_expect( $options['headers']['Authorization'] === 'Bearer ' . SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN, 'The installation credential must reach the private service.' );
    $document = $saved['review'];
    if ( $options['method'] === 'POST' ) {
        $posts[] = $options['headers']['Idempotency-Key'];
        story_review_expect( json_decode( $options['body'], true ) == $saved['input'], 'The service must receive the submitted snapshot.' );
        story_review_expect( $options['headers']['X-SlopCheck-Review-Fingerprint'] === $document['fingerprint'], 'The reviewer must remain pinned.' );
    } else { $document = array( 'fingerprint'=>$document['fingerprint'] ); }
    return array( 'headers'=>array(), 'body'=>wp_json_encode($document), 'response'=>array( 'code'=>200,'message'=>'OK' ) );
}, 10, 3 );
$submit = function ( $nonce, $changes = array(), $connection = null ) use( $post_id, $input, $op, $settings ) {
    $request = new \WP_REST_Request( 'POST', '/synthesis-story-review/v1/posts/' . $post_id . '/reviews' );
    if ( $nonce ) { $request->set_header( 'X-WP-Nonce', $nonce ); }
    $request->set_header( 'Content-Type', 'application/json' );
    $body = array( 'operation'=>$op, 'input'=>array_merge( $input, $changes ) );
    if ( $connection !== false ) {
        $body['connection'] = $connection ?? \Synthesis\StoryReview\review_connection( $settings )['connection'];
    }
    $request->set_body( wp_json_encode( $body ) );
    return rest_do_request( $request );
};
try {
    $nonce=wp_create_nonce( 'wp_rest' );
    $receipt=\Synthesis\StoryReview\receipt_id( $post_id, $op );
    $ids[]=$receipt;
    $unconfirmed=$submit( $nonce, array(), false );
    story_review_expect( $unconfirmed->get_status() === 409 && $contacts === 0 && ! \Synthesis\StoryReview\receipt_status( $receipt ), 'An editor without a confirmed reviewer must stop before contacting a service or spending an allowance.' );
    foreach ( array( array( 'service'=>$settings['service'].'/edition' ), array( 'retention'=>'A different policy.' ) ) as $delta ) {
        $switch = static function ( $current ) use ( $delta ) { return array_merge( $current, $delta ); };
        add_filter( 'pre_option_' . \Synthesis\StoryReview\SETTINGS, $switch, 20 );
        try {
            $blocked = $submit( $nonce );
            $error = $blocked->get_data();
            story_review_expect( $blocked->get_status() === 409 && $error['code'] === 'story_review_connection_changed' && $error['data']['attempt'] === 'not-started', 'A changed route must wait for the writer.' );
            story_review_expect( $error['data']['connection'] === \Synthesis\StoryReview\review_connection( $switch( $settings ) ), 'Show the writer the current disclosure.' );
            story_review_expect( $contacts === 0 && ! \Synthesis\StoryReview\receipt_status( $receipt ), 'A new route cannot receive the old request.' );
        } finally {
            remove_filter( 'pre_option_' . \Synthesis\StoryReview\SETTINGS, $switch, 20 );
        }
    }
    story_review_expect( $submit( '' )->get_status() === 403, 'A fresh editor nonce is required.' );
    $off = function () { return false; };
    add_filter( 'wp_supports_ai',$off );
    story_review_expect( $submit( $nonce )->get_status() === 403, 'The private route must respect the site AI setting.' );
    remove_filter( 'wp_supports_ai',$off );
    $disconnected = static function ( $current ) {
        return array_merge( $current, array( 'mode'=>'native', 'provider'=>'fixture-removed', 'model'=>'fixture' ) );
    };
    add_filter( 'pre_option_' . \Synthesis\StoryReview\SETTINGS, $disconnected, 20 );
    try {
        story_review_expect( $submit( $nonce )->get_status() === 503 && empty( $posts ), 'A removed connector must stop a previously opened editor.' );
        story_review_expect( ! \Synthesis\StoryReview\receipt_status( $receipt ), 'A missing connector must not spend an allowance.' );
    } finally {
        remove_filter( 'pre_option_' . \Synthesis\StoryReview\SETTINGS, $disconnected, 20 );
    }
    story_review_expect( $receipt !== \Synthesis\StoryReview\receipt_id( $post_id + 1, $op ), 'Receipts must be scoped to the post.' );
    story_review_expect( $receipt !== \Synthesis\StoryReview\operation_digest( 'snapshot', get_current_blog_id() . '|' . get_current_user_id() . '|' . $post_id . '|' . $op ), 'A local snapshot must have a separate purpose from the service key.' );
    $broken_key = static function () { return 'malformed'; };
    add_filter( 'pre_option_' . \Synthesis\StoryReview\RECEIPT_KEY_OPTION, $broken_key );
    try {
        story_review_expect( 503 === $submit( $nonce )->get_status() && empty( $posts ), 'Key failure must stop before forwarding the draft.' );
    } finally {
        remove_filter( 'pre_option_' . \Synthesis\StoryReview\RECEIPT_KEY_OPTION, $broken_key );
    }
    $first=$submit( $nonce );
    story_review_expect( $first->get_status() === 200 && $first->get_data()['review']['fingerprint'] === $saved['review']['fingerprint'], 'A private result did not return.' );
    story_review_expect( $posts === array( $receipt ), 'The private service must receive this attempt’s receipt ID.' );
    // Emulate a site rotating its login material without changing the real site configuration.
    $rotate = static function ( $value, $scheme ) { return 'auth' === $scheme ? 'fictional replacement for this test' : $value; };
    add_filter( 'salt', $rotate, 10, 2 );
    try {
        story_review_expect( $receipt === \Synthesis\StoryReview\receipt_id( $post_id, $op ), 'The original receipt was lost when the site rotated its login material.' );
        story_review_expect( $submit( $nonce )->get_status() === 200 && count($posts) === 2 && $posts[0] === $posts[1], 'The private retry did not reuse the exact key.' );
        $changed = $submit( $nonce, array( 'draft'=>$input['draft'] . ' An additional sentence.' ) );
        story_review_expect( $changed->get_status() === 409 && $changed->get_data()['code'] === 'story_review_changed' && count( $posts ) === 2, 'A different draft must never reuse the first request.' );
        $status = new \WP_REST_Request( 'GET', '/synthesis-story-review/v1/posts/' . $post_id . '/reviews/' . $op );
        $status->set_header( 'X-WP-Nonce', $nonce );
        story_review_expect( rest_do_request( $status )->get_data()['state'] === 'used', 'Status must find the original receipt after rotation.' );
    } finally {
        remove_filter( 'salt', $rotate, 10 );
    }
    story_review_expect( \Synthesis\StoryReview\receipt_status( $receipt )['state'] === 'used', 'The site did not record completion.' );
    $new=\Synthesis\StoryReview\receipt_id( $post_id,wp_generate_uuid4() );
    $ids[]=$new;
    $limited=\Synthesis\StoryReview\reserve( $new,hash( 'sha256','fictional' ),array( 'daily'=>1,'concurrent'=>1 ) );
    story_review_expect( is_wp_error( $limited ) && $limited->get_error_code() === 'story_review_allowance', 'A full allowance must stop before a second call.' );
    wp_set_current_user( 0 );
    story_review_expect( $submit( $nonce )->get_status() === 403, 'A signed-out reader cannot submit a post.' );
    \WP_CLI::success( 'Site permission, AI policy, private forwarding, login rotation, replay, changed draft, status and daily allowance passed. No provider call.' );
} finally {
    global $wpdb;
    foreach ( $ids as $id ) { $wpdb->delete( \Synthesis\StoryReview\ledger_table(), array( 'receipt'=>$id ) ); }
    wp_set_current_user( $admins[0]->ID );
    wp_delete_post( $post_id, true );
}
