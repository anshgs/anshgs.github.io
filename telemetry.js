// Aggregate events for the existing GA4 property. No new identifiers or storage.
(() => {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
        typeof window.gtag !== 'function') return;

    function send(name, fields = {}) {
        try {
            window.gtag('event', name, {
                ...fields,
                // Keep arbitrary query strings and fragments out of custom page locations.
                page_location: location.origin + location.pathname,
                page_referrer: ''
            });
        } catch { /* Analytics must never interfere with navigation or the viewer. */ }
    }

    const links = new Map([
        ['Email', 'email'], ['LinkedIn', 'linkedin'], ['Resume', 'resume'],
        ['Google Scholar', 'scholar'], ['GitHub', 'github']
    ]);
    const validAlbum = id => /^(fall|winter|spring|summer)\d{2}$/.test(id);
    document.addEventListener('click', event => {
        const link = event.target.closest?.('a');
        if (!link) return;
        if (link.closest('.social-links')) {
            const target = links.get(link.textContent.trim());
            if (target) send('portfolio_' + target);
        } else if (link.closest('.archive-seasons')) {
            const album = link.hash.slice(1);
            if (validAlbum(album)) send('album_jump', { album });
        } else if (link.pathname === '/gallery.html' && !link.hash) {
            send('portfolio_gallery');
        }
    }, true);

    // Count affected page loads once per failure type, even during a CDN outage.
    const failures = new Set();
    function failure(kind, fields) {
        if (failures.has(kind)) return;
        failures.add(kind);
        send('image_error', { image_kind: kind, ...fields });
    }
    function broken(img) {
        if (img.matches?.('.profile-image')) failure('portrait');
        if (img.matches?.('.gallery-item img')) failure('thumbnail');
    }
    document.addEventListener('error', e => broken(e.target), true);
    // Catch errors that completed before this deferred script ran.
    for (const img of document.images) {
        if (img.complete && img.hasAttribute('src') && !img.naturalWidth) broken(img);
    }

    const dialog = document.getElementById('photoViewer');
    if (dialog) {
        let album, started;
        function finish() {
            if (started == null) return;
            const seconds = Math.round((performance.now() - started) / 1000);
            started = null;
            if (seconds > 0) send('viewer_time', { album, value: seconds });
        }
        function resume() {
            if (album && dialog.open && !document.hidden && started == null) started = performance.now();
        }
        document.addEventListener('gallery-action', ({ detail }) => {
            if (!detail || !validAlbum(detail.album) || !Number.isInteger(detail.number) ||
                detail.number < 1 || detail.number > 9999) return;
            const fields = { album: detail.album, photo_slot: detail.album + '_' + detail.number };
            if (detail.action === 'full_error') return failure('full', fields);
            if (!['open', 'next', 'previous'].includes(detail.action)) return;
            if (detail.action === 'open') {
                finish();
                album = detail.album;
                resume();
            }
            send('photo_' + detail.action, fields);
        });
        dialog.addEventListener('close', finish);
        document.addEventListener('visibilitychange', () => document.hidden ? finish() : resume());
        window.addEventListener('pagehide', finish);
        window.addEventListener('pageshow', resume);
    }

    // Google web-vitals 5.3.0, served locally. Report only the rating and rounded metric.
    import('./vendor/web-vitals.js').then(({ onCLS, onINP, onLCP }) => {
        const reported = new Set();
        function record({ name, id, value, rating }) {
            if (reported.has(id)) return;
            reported.add(id);
            const score = Math.round(value * (name === 'CLS' ? 1000 : 1));
            send('vital_' + name.toLowerCase() + '_' + rating.replace('-', '_'), { value: score });
        }
        onCLS(record);
        onINP(record);
        onLCP(record);
    }).catch(() => {});
})();
