<?php
/**
 * 1.1.0: print the loader first in the head.
 *
 * Moves the module to position 1 of displayHeader, so the loader runs before
 * Google Analytics, Google Tag Manager or pixel modules on the same hook, and
 * drops the displayBeforeBodyClosingTag hook, which never printed anything.
 */
if (!defined('_PS_VERSION_')) {
    exit;
}

/**
 * @param GetCookie $module
 *
 * @return bool
 */
function upgrade_module_1_1_0($module)
{
    $module->unregisterHook('displayBeforeBodyClosingTag');

    return $module->placeFirstInHeader();
}
