<?php
/**
 * GetCookie - GDPR Cookie Consent for PrestaShop
 *
 * @author GetCookie <support@getcookies.co>
 * @copyright 2026 GetCookie
 * @license MIT License
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class GetCookie extends Module
{
    public function __construct()
    {
        $this->name = 'getcookie';
        $this->tab = 'administration';
        $this->version = '1.3.0';
        $this->author = 'GetCookie';
        $this->need_instance = 0;
        $this->ps_versions_compliancy = ['min' => '1.7.0.0', 'max' => _PS_VERSION_];
        $this->bootstrap = true;
        $this->module_key = '';

        parent::__construct();

        $this->displayName = $this->l('GetCookie Cookie Consent');
        $this->description = $this->l('GDPR-compliant cookie consent management with Google Consent Mode v2 and Free Standalone Mode');
        $this->confirmUninstall = $this->l('Are you sure you want to uninstall?');
    }

    public function install()
    {
        if (Shop::isFeatureActive()) {
            Shop::setContext(Shop::CONTEXT_ALL);
        }

        return parent::install()
            && $this->registerHook('displayHeader')
            && $this->placeFirstInHeader()
            && $this->registerHook('displayFooter')
            && $this->registerHook('displayGetCookiesDeclaration')
            && $this->registerHook('actionFrontControllerSetMedia')
            && Configuration::updateValue('GETCOOKIE_ENABLED', true)
            && Configuration::updateValue('GETCOOKIE_DOMAIN_ID', '')
            && Configuration::updateValue('GETCOOKIE_STANDALONE_MODE', true)
            && Configuration::updateValue('GETCOOKIE_FOOTER_LINK', true)
            && Configuration::updateValue('GETCOOKIE_API_KEY', '')
            && Configuration::updateValue('GETCOOKIE_PLUGIN_TOKEN', '')
            && Configuration::updateValue('GETCOOKIE_DECLARATION_LAYOUT', '');
    }

    public function uninstall()
    {
        return Configuration::deleteByName('GETCOOKIE_ENABLED')
            && Configuration::deleteByName('GETCOOKIE_DOMAIN_ID')
            && Configuration::deleteByName('GETCOOKIE_STANDALONE_MODE')
            && Configuration::deleteByName('GETCOOKIE_FOOTER_LINK')
            && Configuration::deleteByName('GETCOOKIE_API_KEY')
            && Configuration::deleteByName('GETCOOKIE_PLUGIN_TOKEN')
            && Configuration::deleteByName('GETCOOKIE_DECLARATION_LAYOUT')
            && Configuration::deleteByName('GETCOOKIE_CONNECT_STATE')
            && parent::uninstall();
    }

    /**
     * Extract a 36-character UUID when a merchant pastes a full loader script or dashboard URL.
     *
     * @param string $rawValue
     * @return string
     */
    private function extractDomainId($rawValue)
    {
        $trimmed = trim((string) $rawValue);
        if ($trimmed === '') {
            return '';
        }
        if (preg_match('/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i', $trimmed, $matches)) {
            return Tools::strtolower($matches[0]);
        }

        return $trimmed;
    }

    /**
     * Check whether a string is a valid 36-character UUID.
     *
     * @param string $value
     * @return bool
     */
    private function isValidUuid($value)
    {
        return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', (string) $value);
    }

    /**
     * Get or generate a CSRF state token for 1-Click Connect.
     *
     * @return string
     */
    private function getConnectState()
    {
        $state = (string) Configuration::get('GETCOOKIE_CONNECT_STATE');
        if ($state === '') {
            $state = Tools::passwdGen(32, 'ALPHANUMERIC');
            Configuration::updateValue('GETCOOKIE_CONNECT_STATE', $state);
        }

        return $state;
    }

    /**
     * Clear PrestaShop Smarty template cache cleanly.
     */
    private function clearCaches()
    {
        if (method_exists('Tools', 'clearSmartyCache')) {
            Tools::clearSmartyCache();
        }
    }

    /**
     * Get the configured Plugin API Token (gcpat_...), falling back to GETCOOKIE_API_KEY.
     *
     * @return string
     */
    private function getPluginToken()
    {
        $token = trim((string) Configuration::get('GETCOOKIE_PLUGIN_TOKEN'));
        if ($token !== '') {
            return $token;
        }

        return trim((string) Configuration::get('GETCOOKIE_API_KEY'));
    }

    public function getContent()
    {
        if (Tools::getValue('gc_clear_cache') === '1' && Tools::getValue('ajax') === '1') {
            $this->clearCaches();
            if (ob_get_level() > 0) {
                ob_clean();
            }
            header('Content-Type: application/json');
            die(json_encode(['ok' => true]));
        }

        $output = '';

        // Handle 1-Click Connect redirect callback.
        $callbackDomainRaw = Tools::getValue('gc_connected_domain_id');
        $callbackState = (string) Tools::getValue('gc_state');
        $callbackToken = trim((string) Tools::getValue('gc_plugin_token'));
        if ($callbackDomainRaw && $callbackState !== '') {
            $expectedState = (string) Configuration::get('GETCOOKIE_CONNECT_STATE');
            $callbackDomain = $this->extractDomainId($callbackDomainRaw);
            if ($expectedState !== '' && hash_equals($expectedState, $callbackState) && $this->isValidUuid($callbackDomain)) {
                Configuration::updateValue('GETCOOKIE_ENABLED', true);
                Configuration::updateValue('GETCOOKIE_DOMAIN_ID', $callbackDomain);
                if ($callbackToken !== '') {
                    Configuration::updateValue('GETCOOKIE_PLUGIN_TOKEN', $callbackToken);
                }
                Configuration::deleteByName('GETCOOKIE_CONNECT_STATE');
                $this->clearCaches();
                $output .= $this->displayConfirmation($this->l('Connected to GetCookies!'));
            } else {
                $output .= $this->displayError($this->l('Could not verify GetCookies connection callback. Please try connecting again.'));
            }
        }

        if (Tools::isSubmit('submit' . $this->name)) {
            $enabled = (bool) Tools::getValue('GETCOOKIE_ENABLED');
            $rawDomainId = Tools::getValue('GETCOOKIE_DOMAIN_ID');
            $domainId = $this->extractDomainId($rawDomainId);
            $standaloneMode = (bool) Tools::getValue('GETCOOKIE_STANDALONE_MODE');
            $footerLink = (bool) Tools::getValue('GETCOOKIE_FOOTER_LINK');
            $apiKey = trim((string) Tools::getValue('GETCOOKIE_API_KEY'));
            $pluginToken = trim((string) Tools::getValue('GETCOOKIE_PLUGIN_TOKEN'));
            $declarationLayout = Tools::strtolower(trim((string) Tools::getValue('GETCOOKIE_DECLARATION_LAYOUT')));
            if (!in_array($declarationLayout, ['', 'accordion', 'table', 'cards', 'flat'], true)) {
                $declarationLayout = '';
            }

            if ($domainId !== '' && !$this->isValidUuid($domainId)) {
                $output .= $this->displayError(
                    $this->l('Invalid Domain ID format. Please paste your 36-character Domain UUID or the full GetCookies loader snippet.')
                );
            } elseif ($enabled && $domainId === '' && !$standaloneMode) {
                $output .= $this->displayError(
                    $this->l('Please enter your GetCookies Domain ID or enable Free Standalone Mode.')
                );
            } else {
                Configuration::updateValue('GETCOOKIE_ENABLED', $enabled);
                Configuration::updateValue('GETCOOKIE_DOMAIN_ID', $domainId);
                Configuration::updateValue('GETCOOKIE_STANDALONE_MODE', $standaloneMode);
                Configuration::updateValue('GETCOOKIE_FOOTER_LINK', $footerLink);
                Configuration::updateValue('GETCOOKIE_API_KEY', $apiKey);
                Configuration::updateValue('GETCOOKIE_PLUGIN_TOKEN', $pluginToken);
                Configuration::updateValue('GETCOOKIE_DECLARATION_LAYOUT', $declarationLayout);
                $this->clearCaches();

                $output .= $this->displayConfirmation($this->l('Settings updated'));
            }
        }

        return $output . $this->renderStatusPanel() . $this->renderPaidStudioPanel() . $this->displayForm();
    }

    /**
     * Render connection status banner, 1-Click Connect, and Preview Banner button.
     *
     * @return string
     */
    private function renderStatusPanel()
    {
        $enabled = (bool) Configuration::get('GETCOOKIE_ENABLED');
        $domainId = $this->extractDomainId(Configuration::get('GETCOOKIE_DOMAIN_ID'));
        $standalone = (bool) Configuration::get('GETCOOKIE_STANDALONE_MODE');
        $isConnected = $enabled && $domainId !== '' && $this->isValidUuid($domainId);
        $isStandaloneActive = $enabled && !$isConnected && $standalone;

        $shopUrl = $this->context->link->getPageLink('index', true);
        $previewUrl = $shopUrl . (strpos($shopUrl, '?') !== false ? '&' : '?') . 'getcookies_preview=1';
        $callbackUrl = $this->context->link->getAdminLink('AdminModules', true, [], ['configure' => $this->name]);
        $state = $this->getConnectState();
        $connectUrl = 'https://getcookies.co/connect-site?' . http_build_query([
            'platform' => 'prestashop',
            'site' => $shopUrl,
            'callback' => $callbackUrl,
            'state' => $state,
        ]);

        if ($isConnected) {
            $safeId = urlencode($domainId);
            $widgetUrl = 'https://getcookies.co/domains/' . $safeId . '/widget';
            $scansUrl = 'https://getcookies.co/domains/' . $safeId . '/scans';
            $statusHtml = '<div class="alert alert-success">'
                . '<strong>' . $this->l('Connected & Ready (GetCookies Cloud)') . '</strong> — '
                . $this->l('GetCookies consent banner is active for Domain ID:') . ' <code>' . htmlspecialchars($domainId, ENT_QUOTES, 'UTF-8') . '</code>'
                . '<div style="margin-top: 10px;">'
                . '<a href="' . htmlspecialchars($previewUrl, ENT_QUOTES, 'UTF-8') . '" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="margin-right: 8px;">'
                . $this->l('Preview Banner') . '</a>'
                . '<a href="' . htmlspecialchars($widgetUrl, ENT_QUOTES, 'UTF-8') . '" target="_blank" rel="noopener noreferrer" class="btn btn-default" style="margin-right: 8px;">'
                . $this->l('Customize Banner') . '</a>'
                . '<a href="' . htmlspecialchars($scansUrl, ENT_QUOTES, 'UTF-8') . '" target="_blank" rel="noopener noreferrer" class="btn btn-default">'
                . $this->l('Cookie Scan & Leak Check') . '</a>'
                . '</div>';
        } elseif ($isStandaloneActive) {
            $statusHtml = '<div class="alert alert-info">'
                . '<strong>' . $this->l('Free Standalone Mode Active (No account needed)') . '</strong> — '
                . $this->l('Your store is showing a GDPR & Google Consent Mode v2 banner locally (with discreet "Powered by GetCookies" badge). Connect in 1 click for automated cookie scans, consent logs, and ad-free paid plans.')
                . '<div style="margin-top: 10px;">'
                . '<button type="button" id="getcookies-connect-btn" class="btn btn-primary" style="margin-right: 8px;">'
                . $this->l('Connect to GetCookies (1 click)') . '</button>'
                . '<a href="' . htmlspecialchars($previewUrl, ENT_QUOTES, 'UTF-8') . '" target="_blank" rel="noopener noreferrer" class="btn btn-default">'
                . $this->l('Preview Banner') . '</a>'
                . '</div>';
        } else {
            $statusHtml = '<div class="alert alert-warning">'
                . '<strong>' . $this->l('Setup Needed') . '</strong> — '
                . $this->l('Connect your GetCookies account in 1 click or enable Free Standalone Mode below.')
                . '<div style="margin-top: 10px;">'
                . '<button type="button" id="getcookies-connect-btn" class="btn btn-primary" style="margin-right: 8px;">'
                . $this->l('Connect to GetCookies (1 click)') . '</button>'
                . '<a href="' . htmlspecialchars($previewUrl, ENT_QUOTES, 'UTF-8') . '" target="_blank" rel="noopener noreferrer" class="btn btn-default">'
                . $this->l('Preview Banner') . '</a>'
                . '</div>';
        }

        $statusHtml .= '<div id="getcookies-connect-live-msg" class="alert alert-success" style="display:none;margin-top:10px;"></div>';
        $statusHtml .= '<p style="margin-top: 10px; margin-bottom: 0; font-size: 12px;">'
            . $this->l('A "Cookie Preferences" link is added automatically in displayFooter when enabled, or add manually:') . ' '
            . '<code>&lt;a href="#cookie-settings" onclick="window.GetCookies&amp;&amp;window.GetCookies.show();return false;"&gt;Cookie Preferences&lt;/a&gt;</code>'
            . '</p></div>';

        $statusHtml .= '<script>(function(){'
            . 'if(window.history&&window.history.replaceState&&window.location.search){'
            . 'var u=new URL(window.location.href);'
            . 'if(u.searchParams.has("gc_plugin_token")||u.searchParams.has("gc_connected_domain_id")||u.searchParams.has("gc_state")){'
            . 'u.searchParams.delete("gc_plugin_token");u.searchParams.delete("gc_connected_domain_id");u.searchParams.delete("gc_state");'
            . 'window.history.replaceState({},document.title,u.toString());'
            . '}'
            . '}'
            . 'var btn=document.getElementById("getcookies-connect-btn");'
            . 'var msg=document.getElementById("getcookies-connect-live-msg");'
            . 'var connectUrl=' . json_encode($connectUrl) . ';'
            . 'var expectedState=' . json_encode($state) . ';'
            . 'var uuidRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;'
            . 'var popup=null;'
            . 'if(btn){btn.addEventListener("click",function(){'
            . 'var w=560,h=720,l=Math.max(0,Math.round((window.screen.width-w)/2)),t=Math.max(0,Math.round((window.screen.height-h)/2));'
            . 'popup=window.open(connectUrl,"getcookies_connect","width="+w+",height="+h+",left="+l+",top="+t+",resizable=yes,scrollbars=yes");'
            . 'if(popup){popup.focus();}else{window.location.href=connectUrl;}'
            . '});}'
            . 'window.addEventListener("message",function(e){'
            . 'if(e.origin!=="https://getcookies.co")return;'
            . 'var d=e.data;if(!d||d.type!=="getcookies:cms-connected"||d.state!==expectedState)return;'
            . 'var id=String(d.domainId||"").trim().toLowerCase();if(!uuidRe.test(id))return;'
            . 'var inp=document.getElementById("GETCOOKIE_DOMAIN_ID")||document.querySelector("input[name=GETCOOKIE_DOMAIN_ID]");'
            . 'if(inp)inp.value=id;'
            . 'var tok=String(d.pluginToken||"").trim();'
            . 'var tokInp=document.getElementById("GETCOOKIE_PLUGIN_TOKEN")||document.querySelector("input[name=GETCOOKIE_PLUGIN_TOKEN]");'
            . 'if(tok&&tokInp)tokInp.value=tok;'
            . 'var en=document.getElementById("active_on");if(en)en.checked=true;'
            . 'if(popup&&!popup.closed)popup.close();'
            . 'if(msg){msg.textContent="Connected to GetCookies! Saving Domain ID "+id+"...";msg.style.display="block";}'
            . 'var form=inp&&inp.closest("form");if(form){var sub=form.querySelector("button[type=submit],input[type=submit]");if(sub)sub.click();else form.submit();}'
            . '});'
            . '})();</script>';

        return $statusHtml;
    }

    /**
     * Render the interactive Paid Mode Studio / Free Preview panel.
     *
     * @return string
     */
    private function renderPaidStudioPanel()
    {
        $domainId = $this->extractDomainId(Configuration::get('GETCOOKIE_DOMAIN_ID'));
        $validDomainId = $this->isValidUuid($domainId) ? $domainId : '';
        $pluginToken = $this->getPluginToken();
        $shopUrl = $this->context->link->getPageLink('index', true);
        $callbackUrl = $this->context->link->getAdminLink('AdminModules', true, [], ['configure' => $this->name]);
        $clearCacheUrl = $callbackUrl . (strpos($callbackUrl, '?') !== false ? '&' : '?') . 'gc_clear_cache=1&ajax=1';
        $connectUrl = 'https://getcookies.co/connect-site?' . http_build_query([
            'platform' => 'prestashop',
            'site' => $shopUrl,
            'callback' => $callbackUrl,
            'state' => $this->getConnectState(),
        ]);
        $scriptUrl = $this->_path . 'views/js/admin-paid-studio.js?v=1.3.0';

        return '<div id="getcookies-paid-studio-root"'
            . ' data-domain-id="' . htmlspecialchars($validDomainId, ENT_QUOTES, 'UTF-8') . '"'
            . ' data-plugin-token="' . htmlspecialchars($pluginToken, ENT_QUOTES, 'UTF-8') . '"'
            . ' data-api-base="https://getcookies.co"'
            . ' data-shop-url="' . htmlspecialchars($shopUrl, ENT_QUOTES, 'UTF-8') . '"'
            . ' data-connect-url="' . htmlspecialchars($connectUrl, ENT_QUOTES, 'UTF-8') . '"'
            . ' data-clear-cache-url="' . htmlspecialchars($clearCacheUrl, ENT_QUOTES, 'UTF-8') . '"'
            . ' data-hook-snippet="{hook h=&#039;displayGetCookiesDeclaration&#039;}"'
            . '></div>'
            . '<script src="' . htmlspecialchars($scriptUrl, ENT_QUOTES, 'UTF-8') . '"></script>';
    }

    public function displayForm()
    {
        $default_lang = (int) Configuration::get('PS_LANG_DEFAULT');

        $fields_form = [
            'form' => [
                'legend' => [
                    'title' => $this->l('GetCookie Configuration'),
                ],
                'input' => [
                    [
                        'type' => 'switch',
                        'label' => $this->l('Enable Cookie Consent'),
                        'name' => 'GETCOOKIE_ENABLED',
                        'is_bool' => true,
                        'values' => [
                            [
                                'id' => 'active_on',
                                'value' => 1,
                                'label' => $this->l('Enabled')
                            ],
                            [
                                'id' => 'active_off',
                                'value' => 0,
                                'label' => $this->l('Disabled')
                            ]
                        ],
                    ],
                    [
                        'type' => 'switch',
                        'label' => $this->l('Free Standalone Mode (No Account Needed)'),
                        'name' => 'GETCOOKIE_STANDALONE_MODE',
                        'is_bool' => true,
                        'desc' => $this->l('Shows a working GDPR & Google Consent Mode v2 banner with a discreet "Powered by GetCookies" badge when Domain ID is empty.'),
                        'values' => [
                            [
                                'id' => 'standalone_on',
                                'value' => 1,
                                'label' => $this->l('Yes')
                            ],
                            [
                                'id' => 'standalone_off',
                                'value' => 0,
                                'label' => $this->l('No')
                            ]
                        ],
                    ],
                    [
                        'type' => 'text',
                        'label' => $this->l('Domain ID'),
                        'name' => 'GETCOOKIE_DOMAIN_ID',
                        'size' => 50,
                        'required' => false,
                        'desc' => $this->l('Optional when using Free Standalone Mode. Paste your Domain UUID or full GetCookies loader snippet.'),
                    ],
                    [
                        'type' => 'switch',
                        'label' => $this->l('Show Footer Preferences Link'),
                        'name' => 'GETCOOKIE_FOOTER_LINK',
                        'is_bool' => true,
                        'desc' => $this->l('Adds a "Cookie Preferences" link in the store footer so visitors can reopen consent settings.'),
                        'values' => [
                            [
                                'id' => 'footer_on',
                                'value' => 1,
                                'label' => $this->l('Yes')
                            ],
                            [
                                'id' => 'footer_off',
                                'value' => 0,
                                'label' => $this->l('No')
                            ]
                        ],
                    ],
                    [
                        'type' => 'text',
                        'label' => $this->l('Plugin API Token (gcpat_...)'),
                        'name' => 'GETCOOKIE_PLUGIN_TOKEN',
                        'size' => 50,
                        'required' => false,
                        'desc' => $this->l('Automatically filled by 1-Click Connect. Required for in-admin Paid Mode controls (1-Click Design Match, Banner Customizer, Dynamic Cookie Page & Visibility).'),
                    ],
                    [
                        'type' => 'select',
                        'label' => $this->l('Cookie Declaration Default Layout'),
                        'name' => 'GETCOOKIE_DECLARATION_LAYOUT',
                        'desc' => $this->l('Default layout when embedding {hook h=\'displayGetCookiesDeclaration\'} (leave on Studio setting to control from Paid Mode Studio).'),
                        'options' => [
                            'query' => [
                                ['id' => '', 'name' => $this->l('Use GetCookies Studio setting')],
                                ['id' => 'accordion', 'name' => $this->l('Accordion')],
                                ['id' => 'table', 'name' => $this->l('Table')],
                                ['id' => 'cards', 'name' => $this->l('Cards')],
                                ['id' => 'flat', 'name' => $this->l('Flat')],
                            ],
                            'id' => 'id',
                            'name' => 'name',
                        ],
                    ],
                    [
                        'type' => 'text',
                        'label' => $this->l('API Key'),
                        'name' => 'GETCOOKIE_API_KEY',
                        'size' => 50,
                        'desc' => $this->l('Your GetCookie API Key (optional)'),
                    ],
                ],
                'submit' => [
                    'title' => $this->l('Save'),
                ],
            ],
        ];

        $helper = new HelperForm();
        $helper->module = $this;
        $helper->name_controller = $this->name;
        $helper->token = Tools::getAdminTokenLite('AdminModules');
        $helper->currentIndex = AdminController::$currentIndex . '&configure=' . $this->name;
        $helper->default_form_language = $default_lang;
        $helper->allow_employee_form_lang = $default_lang;

        $helper->title = $this->displayName;
        $helper->show_toolbar = true;
        $helper->toolbar_scroll = true;
        $helper->submit_action = 'submit' . $this->name;
        $helper->toolbar_btn = [
            'save' => [
                'desc' => $this->l('Save'),
                'href' => AdminController::$currentIndex . '&configure=' . $this->name . '&save' . $this->name .
                    '&token=' . Tools::getAdminTokenLite('AdminModules'),
            ],
            'back' => [
                'href' => AdminController::$currentIndex . '&token=' . Tools::getAdminTokenLite('AdminModules'),
                'desc' => $this->l('Back to list')
            ]
        ];

        $helper->fields_value['GETCOOKIE_ENABLED'] = Configuration::get('GETCOOKIE_ENABLED');
        $helper->fields_value['GETCOOKIE_STANDALONE_MODE'] = Configuration::get('GETCOOKIE_STANDALONE_MODE') !== false ? Configuration::get('GETCOOKIE_STANDALONE_MODE') : 1;
        $helper->fields_value['GETCOOKIE_DOMAIN_ID'] = Configuration::get('GETCOOKIE_DOMAIN_ID');
        $helper->fields_value['GETCOOKIE_FOOTER_LINK'] = Configuration::get('GETCOOKIE_FOOTER_LINK') !== false ? Configuration::get('GETCOOKIE_FOOTER_LINK') : 1;
        $helper->fields_value['GETCOOKIE_PLUGIN_TOKEN'] = Configuration::get('GETCOOKIE_PLUGIN_TOKEN');
        $helper->fields_value['GETCOOKIE_DECLARATION_LAYOUT'] = Configuration::get('GETCOOKIE_DECLARATION_LAYOUT');
        $helper->fields_value['GETCOOKIE_API_KEY'] = Configuration::get('GETCOOKIE_API_KEY');

        return $helper->generateForm([$fields_form]);
    }

    public function hookDisplayHeader()
    {
        if (!Configuration::get('GETCOOKIE_ENABLED')) {
            return '';
        }

        $domainId = $this->extractDomainId(Configuration::get('GETCOOKIE_DOMAIN_ID'));
        $standaloneMode = Configuration::get('GETCOOKIE_STANDALONE_MODE') !== false ? (bool) Configuration::get('GETCOOKIE_STANDALONE_MODE') : true;
        $isPreview = Tools::getValue('getcookies_preview') === '1';

        $standaloneScriptTag = '';
        if ($domainId === '') {
            if (!$standaloneMode) {
                return '';
            }
            $standaloneUrl = $this->_path . 'views/js/standalone-banner.min.js';
            $previewAttr = $isPreview ? ' data-preview="true"' : '';
            $standaloneScriptTag = '<script src="'
                . htmlspecialchars($standaloneUrl, ENT_QUOTES, 'UTF-8')
                . '" data-platform="prestashop" data-show-branding="true" data-cfasync="false" data-no-optimize="1" data-no-defer="1"'
                . $previewAttr
                . '></script>';
        }

        $this->context->smarty->assign([
            'domain_id' => $domainId,
            'is_preview' => $isPreview,
            'standalone_script_tag' => $standaloneScriptTag,
        ]);

        return $this->display(__FILE__, 'views/templates/hook/header.tpl');
    }

    public function hookDisplayFooter()
    {
        if (!Configuration::get('GETCOOKIE_ENABLED')) {
            return '';
        }

        $showFooter = Configuration::get('GETCOOKIE_FOOTER_LINK');
        if ($showFooter !== false && !$showFooter) {
            return '';
        }

        $domainId = $this->extractDomainId(Configuration::get('GETCOOKIE_DOMAIN_ID'));
        $standaloneMode = Configuration::get('GETCOOKIE_STANDALONE_MODE') !== false ? (bool) Configuration::get('GETCOOKIE_STANDALONE_MODE') : true;
        if ($domainId === '' && !$standaloneMode) {
            return '';
        }

        return $this->display(__FILE__, 'views/templates/hook/footer.tpl');
    }

    /**
     * Moves the module to position 1 of displayHeader, above Google Analytics,
     * Google Tag Manager and pixel modules on the same hook. The loader sets the
     * Consent Mode defaults, and Google tags only read defaults queued before them.
     *
     * @return bool
     */
    public function placeFirstInHeader()
    {
        $idHook = (int) Hook::getIdByName('displayHeader');
        if (!$idHook) {
            return false;
        }
        if ((int) $this->getPosition($idHook) <= 1) {
            return true;
        }
        // $way = false moves the module up; position 1 is the top of the hook.
        // updatePosition() returns false when there is nothing to swap with,
        // which is not an error here.
        $this->updatePosition($idHook, false, 1);

        return true;
    }

    public function hookActionFrontControllerSetMedia()
    {
        // Register additional CSS/JS if needed
    }

    /**
     * Renders the auto-updated GetCookies Cookie Declaration (`{hook h='displayGetCookiesDeclaration'}`).
     *
     * @param array $params Optional `layout` (`accordion`, `table`, `cards`, `flat`) and `language`.
     * @return string
     */
    public function hookDisplayGetCookiesDeclaration($params = [])
    {
        $domainId = $this->extractDomainId(Configuration::get('GETCOOKIE_DOMAIN_ID'));
        if ($domainId === '' || !$this->isValidUuid($domainId)) {
            return '';
        }

        $iso = isset($params['language']) && $params['language'] !== ''
            ? (string) $params['language']
            : (isset($this->context->language->iso_code) ? (string) $this->context->language->iso_code : 'en');
        $iso = Tools::strtolower(substr($iso, 0, 2));
        if ($iso === 'nb' || $iso === 'nn') {
            $iso = 'no';
        }

        $layout = isset($params['layout']) ? Tools::strtolower(trim((string) $params['layout'])) : '';
        if ($layout === '') {
            $layout = Tools::strtolower(trim((string) Configuration::get('GETCOOKIE_DECLARATION_LAYOUT')));
        }
        if (!in_array($layout, ['accordion', 'table', 'cards', 'flat'], true)) {
            $layout = '';
        }

        $this->context->smarty->assign([
            'getcookie_declaration_domain_id' => $domainId,
            'getcookie_declaration_lang' => $iso,
            'getcookie_declaration_layout' => $layout,
        ]);

        return $this->display(__FILE__, 'views/templates/hook/declaration.tpl');
    }
}
