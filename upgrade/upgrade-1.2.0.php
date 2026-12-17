<?php
/**
 * Upgrade GetCookie module to v1.2.0
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_1_2_0($module)
{
    Configuration::updateValue('GETCOOKIE_STANDALONE_MODE', true);
    Configuration::updateValue('GETCOOKIE_FOOTER_LINK', true);
    Configuration::deleteByName('GETCOOKIE_POSITION');
    Configuration::deleteByName('GETCOOKIE_AUTO_BLOCK');

    return $module->registerHook('displayFooter')
        && $module->placeFirstInHeader();
}
