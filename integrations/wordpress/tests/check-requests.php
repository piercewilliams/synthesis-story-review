<?php
// The package test loads the built adapter directly. WP-CLI uses the active plugin.
if ( defined( 'WP_CLI' ) && WP_CLI ) {
    $fixture = $args[0];
} elseif ( PHP_SAPI === 'cli' && isset( $argv[1], $argv[2] ) ) {
    define( 'ABSPATH', __DIR__ . '/' );
    // The standalone package test runs without WordPress. Its record fixtures all use absolute URLs.
    function wp_parse_url( $url ) { return parse_url( $url ); }
    require $argv[1] . '/includes/input.php';
    $fixture = $argv[2];
} else { exit( 1 ); }
$cases = json_decode( file_get_contents( $fixture ), true, 512, JSON_THROW_ON_ERROR );
$failures = array();
foreach ( $cases as $case ) {
    try {
        $input = \Synthesis\StoryReview\validate_input( $case['input'] );
        $records = $input['sources'] ?? ( isset( $input['source'] ) ? array( $input['source'] ) : array() );
        if ( $records !== $case['records'] ) { throw new RuntimeException( 'The reporting record changed.' ); }
        $plan = \Synthesis\StoryReview\native_request( $input, $case['payload']['gameListings'] ?? null );
        if ( $plan['system'] !== $case['system'] || $plan['max'] !== $case['max'] || $plan['payload'] !== $case['payload'] ) {
            throw new RuntimeException( 'The editorial request differs.' );
        }
    } catch ( Throwable $error ) {
        $failures[] = $case['name'] . ': ' . $error->getMessage();
    }
}
if ( $failures ) { throw new RuntimeException( implode( "\n", $failures ) ); }

// An installation must enforce the same boundary even if the editor is bypassed.
// The book symbol occupies two units. Field limits also apply to a short draft.
$short = array(
    'draftId' => 'limits',
    'draft' => 'One post.',
    'assignment' => str_repeat( 'a', 3998 ) . '📚',
    'question' => str_repeat( 'q', 598 ) . '📚',
);
$exact = $short;
$link = 'https://example.test/caf%C3%A9';
$exact['source'] = array(
    'name' => 'Log',
    'text' => str_repeat( 'x', 48000 - 4600 - strlen( $short['draft'] . 'Log' . $link ) - 2 ) . '📚',
    'url' => $link,
);
$validated = \Synthesis\StoryReview\validate_input( $exact );
foreach ( $exact as $key => $value ) {
    if ( $validated[ $key ] !== $value ) { throw new RuntimeException( 'A field changed at the review limit.' ); }
}
$long = $exact;
$long['source']['text'] .= 'x';
$long_question = $short;
$long_question['question'] .= '?';
$long_assignment = $short;
$long_assignment['assignment'] .= 'x';
foreach ( array( $long, $long_question, $long_assignment ) as $too_long ) {
    try {
        \Synthesis\StoryReview\validate_input( $too_long );
        throw new RuntimeException( 'Expected the oversized review to stop before service selection.' );
    } catch ( InvalidArgumentException $expected ) {
        // A length error is the expected response.
    }
}
echo count( $cases ) . " native requests match the standalone reviewer.\n";
