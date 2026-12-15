# Dans le serveur HTTPS d?di? uniquement.
location / {
    if ($request_method != GET) { return 405; }
    proxy_pass http://127.0.0.1:43874;
    proxy_http_version 1.1;
    proxy_set_header Host 127.0.0.1:43874;
    proxy_set_header Connection "";
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_set_header Origin "";
    proxy_buffering off;
    proxy_read_timeout 1h;
    add_header X-Frame-Options DENY always;
}
