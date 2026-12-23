# syntax=docker/dockerfile:1
# Build with --platform linux/amd64. Use the Ubuntu XFCE ls16 release from the Webtop verification.
FROM alpine:3.23 AS driver
ARG TARGETARCH
RUN test "$TARGETARCH" = amd64
# Archive and both verbatim license files are pinned by CodeY/scripts/engine-pins.json.
ADD --checksum=sha256:feb2b9728dd709ddc190676330c0b60354710c6ef3d36ccd3519e0da97c743c5 https://github.com/trycua/cua/releases/download/cua-driver-rs-v0.83.0/cua-driver-rs-0.83.0-linux-x86_64-binary.tar.gz /download/driver.tar.gz
ADD --checksum=sha256:c0779290c1d4783169aa3dbfb55feb505e563ef8a004bbf55298ceffcfbda8d9 https://raw.githubusercontent.com/trycua/cua/7850821ec859224702479bab8615ec05aa2927be/LICENSE.md /licenses/LICENSE
ADD --checksum=sha256:86c61ad1c9e8067994e6df89e50497dd70b83e8a82fd6d43b2e197814f4bd6fc https://raw.githubusercontent.com/trycua/cua/7850821ec859224702479bab8615ec05aa2927be/libs/cua-driver/rust/THIRD_PARTY_NOTICES.md /licenses/THIRD_PARTY_NOTICES.md
RUN mkdir /driver && tar -xzf /download/driver.tar.gz -C /driver cua-driver

FROM lscr.io/linuxserver/webtop:ubuntu-xfce-c069b8aa-ls16
# The node sets PASSWORD per instance at creation time.
ENV PUID=501 PGID=20 CUSTOM_USER=abc DISABLE_SUDO=true HARDEN_DESKTOP=true START_DOCKER=false \
    SELKIES_COMMAND_ENABLED=false SELKIES_CLIPBOARD_ENABLED=false SELKIES_ENABLE_BASIC_AUTH=true \
    CUA_DRIVER_RS_TELEMETRY_ENABLED=false CUA_DRIVER_RS_UPDATE_CHECK=false
COPY --from=driver --chmod=0755 /driver/cua-driver /usr/local/bin/cua-driver
COPY --from=driver --chmod=0644 /licenses/ /usr/local/share/licenses/cua-driver/
COPY rootfs/ /
# ls16's svc-selkies already depends on init-services, including PUID/PGID setup.
RUN test -f /etc/s6-overlay/s6-rc.d/svc-selkies/type && \
    chmod 0755 /etc/s6-overlay/s6-rc.d/svc-cua-driver/run && \
    install -d -m 0755 -o 501 -g 20 /config/workspace && \
    install -d -m 0700 -o 501 -g 20 /config/.cua && \
    cua-driver serve --help >/dev/null && cua-driver call --help >/dev/null
