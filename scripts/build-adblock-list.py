"""Build public/app/adblock.txt for the 4cima apps from EasyList + uBlock badware.
Format: '#' comment, '@host' = owner ad host (never blocked in the site's own context),
'/path' = URL path fragment to block in third-party (server) context, anything else = blocked host.
Usage: python3 scripts/build-adblock-list.py public/app/adblock.txt
Then copy the result to the apps (Android assets/adblock.txt, desktop src/adblock.txt.gz) when rebuilding them;
installed apps pick up the new list from the site within a day without an update."""
import re, sys, datetime, urllib.request
SOURCES = {
    'easylist_adservers.txt': 'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_adservers.txt',
    'easylist_adservers_popup.txt': 'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_adservers_popup.txt',
    'easylist_thirdparty_popup.txt': 'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_thirdparty_popup.txt',
    'badware.txt': 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/badware.txt',
}
TEXTS = {k: urllib.request.urlopen(u, timeout=60).read().decode('utf-8', 'ignore') for k, u in SOURCES.items()}
rule = re.compile(r'^\|\|([a-z0-9][a-z0-9.-]*\.[a-z0-9-]{2,})\^(?:\$(.*))?$')
hosts = set()
for f, text in TEXTS.items():
    for line in text.splitlines():
        line = line.strip().lower()
        if not line or line[0] in '![' or line.startswith('@@') or '#' in line:
            continue
        m = rule.match(line)
        if not m:
            continue
        opts = m.group(2) or ''
        if 'domain=' in opts or 'to=' in opts or 'from=' in opts or 'denyallow' in opts:
            continue
        hosts.add(m.group(1))
OWNER = ['4cima.com', '4cima.stream', 'professionalsusceptible.com', 'kettledroopingcontinuation.com',
         'sadpicture.com', 'conventionalresponse.com', 'elementarywhole.com', 'n6wxm.com',
         'adsterra.com', 'hilltopads.net', 'hilltopads.com', 'monetag.com', 'propellerads.com']
# Never block these anywhere (site, sign-in, video CDNs used by players, Cloudflare challenge)
SAFE = {'google.com', 'googleapis.com', 'gstatic.com', 'accounts.google.com', 'youtube.com', 'ytimg.com',
        'googlevideo.com', 'cloudflare.com', 'challenges.cloudflare.com', 'jsdelivr.net', 'cdnjs.cloudflare.com',
        'github.com', 'githubusercontent.com', 'tmdb.org', 'themoviedb.org', 'image.tmdb.org'}
hosts = {h for h in hosts if h not in SAFE and not any(h == s or h.endswith('.' + s) for s in ('4cima.com', '4cima.stream'))}
# collapse subdomains already covered by a parent
final = sorted(h for h in hosts if not any(h.endswith('.' + p) for p in [h.split('.', i)[-1] for i in range(1, h.count('.'))] if p in hosts))
PATHS = ['/aclib.js', '/lib/aclib', '/acscdn/', '/pop.js', '/popunder', '/invoke.js?', '/afu.php', '/watch.xml?key=']
out = ['# 4cima apps ad blocklist — server (third-party) context only; the site\'s own ads are never blocked',
       '# Built ' + datetime.date.today().isoformat() + ' from EasyList (easylist.to, CC BY-SA 3.0) and uBlock Origin badware list (GPLv3)',
       '# Lines: @host = site-owner ad host, /path = blocked URL fragment, other = blocked host (and its subdomains)']
out += ['@' + h for h in OWNER] + PATHS + final
open(sys.argv[1], 'w').write('\n'.join(out) + '\n')
print(len(final), 'hosts')
