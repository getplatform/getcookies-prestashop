{*
* GetCookie Widget Template
*}
{if $domain_id}
<!-- GetCookie Widget: synchronous on purpose (no async or defer), first in displayHeader.
     data-cfasync="false" keeps Cloudflare Rocket Loader from delaying it. -->
<script
    src="https://api.getcookies.co/api/v1/widget/loader.js?id={$domain_id|escape:'url'}"
    data-domain-id="{$domain_id|escape:'html':'UTF-8'}"
    data-platform="prestashop"
    data-cfasync="false"
    data-no-optimize="1"
    data-no-defer="1"
    {if $is_preview}data-preview="true"{/if}
></script>
<script data-cfasync="false">window.getCookiesPlatform = 'prestashop';</script>
<!-- End GetCookie Widget -->
{elseif $standalone_script_tag}
{$standalone_script_tag nofilter}
{/if}
