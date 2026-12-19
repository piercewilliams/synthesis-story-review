<?php
namespace Synthesis\StoryReview;
defined( 'ABSPATH' ) || exit;
function settings() {
    return wp_parse_args( (array) get_option( SETTINGS, array() ), array(
        'mode'=>'demo', 'provider'=>'', 'model'=>'', 'service'=>'', 'retention'=>'',
        'roles'=>array( 'administrator', 'editor', 'author' ), 'daily'=>20, 'concurrent'=>2,
    ) );
}
function may_review( $config = null ) {
    $config = $config ?? settings();
    return (bool) array_intersect( wp_get_current_user()->roles, $config['roles'] );
}

function private_address_valid( $url ) {
    $address = wp_parse_url( $url );
    return ! empty( $address['host'] ) && ( $address['scheme'] ?? '' ) === 'https'
        && ! isset( $address['user'] ) && ! isset( $address['pass'] )
        && ! isset( $address['fragment'] ) && ! isset( $address['query'] );
}

// Check only local configuration. Provider support and private service metadata
// are checked again with the actual request, before reserving an allowance.
function connection_issue( $config, $registered = null ) {
    if ( ! in_array( $config['mode'], array( 'native', 'private' ), true ) ) { return 'practice'; }
    if ( ! wp_supports_ai() ) { return 'policy'; }
    if ( $config['mode'] === 'private' ) {
        if ( ! private_address_valid( $config['service'] ) ) { return 'address'; }
        if ( ! trim( $config['retention'] ) ) { return 'notice'; }
        if ( ! service_token() ) { return 'credential'; }
    } else {
        if ( ! in_array( $config['provider'], $registered ?? providers(), true ) ) { return 'provider'; }
        if ( ! trim( $config['model'] ) ) { return 'model'; }
    }
    return '';
}

// Only the settings that affect where this story goes or how it is kept.
// This comparison identifies a change. Permissions are checked separately.
function review_connection( $config ) {
    $private = $config['mode'] === 'private';
    $route = $private ? array( $config['service'], $config['retention'] ) : array( $config['provider'], $config['model'] );
    return array(
        'mode' => $config['mode'],
        'destination' => $private ? wp_parse_url( $config['service'], PHP_URL_HOST ) : trim( $config['provider'] . ' ' . $config['model'] ),
        'retention' => $private ? $config['retention'] : '',
        'connection' => hash( 'sha256', wp_json_encode( array( $config['mode'], $route ) ) ),
    );
}

function writer_availability( $config ) {
    if ( $config['mode'] === 'demo' ) {
        return __( 'This site offers the saved library example. You can try edits there without sending your post.', 'synthesis-story-review' );
    }
    if ( ! may_review( $config ) ) {
        return __( 'Your role can use the example. Ask a site administrator about access to reviews of your own posts.', 'synthesis-story-review' );
    }
    $issue = connection_issue( $config );
    if ( $issue === 'policy' ) {
        return __( 'WordPress has turned off AI for this request. The library example works without AI.', 'synthesis-story-review' );
    }
    return $issue ? __( "The site's review connection needs attention. Ask your administrator to check it.", 'synthesis-story-review' ) : '';
}

function setup_message( $config, $registered ) {
    switch ( connection_issue( $config, $registered ) ) {
        case 'practice':
            return __( 'Practice only. Choose a connection below to let writers review their own posts.', 'synthesis-story-review' );
        case 'policy':
            return __( 'WordPress has disabled AI for this request. Check the site’s AI policy before using live reviews.', 'synthesis-story-review' );
        case 'provider':
            return __( 'WordPress no longer lists the saved connector. Check Settings → Connectors, then reload this page and enter the model ID for a listed connector.', 'synthesis-story-review' );
        case 'model':
            return __( 'Enter the model ID for your selected connector.', 'synthesis-story-review' );
        case 'address':
            return __( 'Check the private service HTTPS address. Leave out login details, query parameters and fragments.', 'synthesis-story-review' );
        case 'notice':
            return __( 'Enter the private service retention notice so writers know how the service handles their work.', 'synthesis-story-review' );
        case 'credential':
            return __( 'The private service credential is missing. Ask the host to set SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN on the server.', 'synthesis-story-review' );
    }
    if ( ! array_intersect( array_keys( wp_roles()->roles ), $config['roles'] ) ) {
        return __( 'No current role can request a review. Select the roles you want to allow.', 'synthesis-story-review' );
    }
    return __( 'The saved settings include a connection and at least one role. To test a live review, use a fictional post you can share. That review may incur a charge.', 'synthesis-story-review' );
}
function sanitize_settings( $raw ) {
    if ( ! is_array( $raw ) ) { return settings(); }
    $mode = $raw['mode'] ?? 'demo';
    $roles = array_intersect( array_keys( wp_roles()->roles ), (array) ( $raw['roles'] ?? array() ) );
    $out = array( 'mode'=>in_array( $mode, array( 'native','private','demo' ), true ) ? $mode : 'demo',
        'roles'=>array_values( $roles ), 'provider'=>sanitize_key( $raw['provider'] ?? '' ),
        'model'=>sanitize_text_field( $raw['model'] ?? '' ), 'retention'=>sanitize_text_field( $raw['retention'] ?? '' ),
        'service'=>untrailingslashit( esc_url_raw( $raw['service'] ?? '', array( 'https' ) ) ),
        'daily'=>min( 10000, max( 1, intval( $raw['daily'] ?? 20 ) ) ),
        'concurrent'=>min( 50, max( 1, intval( $raw['concurrent'] ?? 2 ) ) ) );
    if ( $mode === 'private' && ( ! private_address_valid( $out['service'] ) || ! $out['retention'] || ! service_token() ) ) {
        add_settings_error( SETTINGS, 'private', __( 'Enter the private HTTPS service address and its retention notice. Set SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN on the host first.', 'synthesis-story-review' ) );
        return settings();
    }
    if ( $mode === 'native' && ( ! $out['model'] || ! $out['provider'] || ! in_array( $out['provider'], providers(), true ) ) ) {
        add_settings_error( SETTINGS, 'provider', __( 'Choose a registered site connector and enter its model ID.', 'synthesis-story-review' ) );
        return settings();
    }
    return $out;
}
function service_token() {
    return defined( 'SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN' ) ? SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN : getenv( 'SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN' );
}
function providers() {
    try {
        return class_exists( '\\WordPress\\AiClient\\AiClient' ) ? \WordPress\AiClient\AiClient::defaultRegistry()->getRegisteredProviderIds() : array();
    } catch ( \Throwable $error ) {
        // A connector can fail during registration. Keep the saved example and settings available.
        return array();
    }
}
function settings_screen() {
    if ( ! current_user_can( 'manage_options' ) ) { return; }
    $s=settings(); $name=SETTINGS;
    $registered = providers();
    ?>
    <div class="wrap"><h1><?php esc_html_e( 'Story Review settings', 'synthesis-story-review' ); ?></h1>
    <div class="card">
        <h2><?php esc_html_e( 'Saved review settings', 'synthesis-story-review' ); ?></h2>
        <p><?php echo esc_html( setup_message( $s, $registered ) ); ?></p>
        <p><?php esc_html_e( 'This check uses local settings only. It sends no post and uses no reviews.', 'synthesis-story-review' ); ?></p>
        <?php if ( current_user_can( 'edit_posts' ) ) : ?>
            <a href="<?php echo esc_url( admin_url( 'tools.php?page=synthesis-story-review' ) ); ?>"><?php esc_html_e( 'Try the saved library example', 'synthesis-story-review' ); ?></a>
        <?php endif; ?>
    </div>
    <form method="post" action="options.php"><?php settings_fields( SETTINGS ); ?>
    <table class="form-table"><tbody>
    <tr><th><label for="ssr-mode"><?php esc_html_e( 'Review connection', 'synthesis-story-review' ); ?></label></th><td><select id="ssr-mode" name="<?php echo esc_attr( $name ); ?>[mode]">
    <?php foreach ( array( 'demo'=>__( 'Practice only', 'synthesis-story-review' ), 'native'=>__( 'WordPress site connector', 'synthesis-story-review' ), 'private'=>__( 'Publisher’s Story Review service', 'synthesis-story-review' ) ) as $id=>$label ) : ?>
    <option value="<?php echo esc_attr( $id ); ?>" <?php selected( $s['mode'], $id ); ?>><?php echo esc_html( $label ); ?></option><?php endforeach; ?></select></td></tr>
    <tr><th><label for="ssr-provider"><?php esc_html_e( 'Site connector', 'synthesis-story-review' ); ?></label></th><td><select id="ssr-provider" aria-describedby="ssr-connector-help" name="<?php echo esc_attr( $name ); ?>[provider]">
    <option value=""><?php echo esc_html( $registered ? __( 'Choose a connector', 'synthesis-story-review' ) : __( 'No registered connectors', 'synthesis-story-review' ) ); ?></option>
    <?php foreach ( $registered as $id ) : ?><option <?php selected( $s['provider'], $id ); ?>><?php echo esc_html( $id ); ?></option><?php endforeach; ?></select>
    <p class="description" id="ssr-connector-help">
        <a href="<?php echo esc_url( admin_url( 'options-connectors.php' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Open WordPress Connectors in a new tab', 'synthesis-story-review' ); ?></a>.
        <?php esc_html_e( 'Connect the account there. Choose the connector and enter its model ID here. Writers see the provider and model before sending a post.', 'synthesis-story-review' ); ?>
    </p></td></tr>
    <?php foreach ( array( 'model'=>__( 'Model ID at the site connector', 'synthesis-story-review' ), 'service'=>__( 'Private service HTTPS address', 'synthesis-story-review' ), 'retention'=>__( 'Private service retention notice', 'synthesis-story-review' ), 'daily'=>__( 'Reviews allowed per UTC day', 'synthesis-story-review' ), 'concurrent'=>__( 'Simultaneous reviews allowed', 'synthesis-story-review' ) ) as $key=>$label ) : ?>
    <tr><th><label for="ssr-<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $label ); ?></label></th><td><input class="regular-text" id="ssr-<?php echo esc_attr( $key ); ?>" type="<?php echo in_array( $key, array( 'daily','concurrent' ), true ) ? 'number' : 'text'; ?>" name="<?php echo esc_attr( $name . '[' . $key . ']' ); ?>" value="<?php echo esc_attr( $s[$key] ); ?>"/></td></tr>
    <?php endforeach; ?><tr><th><?php esc_html_e( 'Roles allowed to run a review', 'synthesis-story-review' ); ?></th><td>
    <?php foreach ( wp_roles()->roles as $id=>$role ) : ?><label><input type="checkbox" name="<?php echo esc_attr( $name ); ?>[roles][]" value="<?php echo esc_attr( $id ); ?>" <?php checked( in_array( $id,$s['roles'],true ) ); ?>><?php echo esc_html( translate_user_role( $role['name'] ) ); ?></label><br><?php endforeach; ?>
    </td></tr></tbody></table><?php submit_button(); ?></form></div><?php
}
