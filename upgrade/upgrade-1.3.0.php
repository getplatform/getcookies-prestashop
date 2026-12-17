<?php
/**
 * Upgrade GetCookie module to v1.3.0
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_1_3_0($module)
{
    if (Configuration::get('GETCOOKIE_PLUGIN_TOKEN') === false) {
        Configuration::updateValue('GETCOOKIE_PLUGIN_TOKEN', '');
    }
    if (Configuration::get('GETCOOKIE_DECLARATION_LAYOUT') === false) {
        Configuration::updateValue('GETCOOKIE_DECLARATION_LAYOUT', '');
    }

    return $module->registerHook('displayFooter')
        && $module->registerHook('displayGetCookiesDeclaration')
        && $module->placeFirstInHeader();
}
