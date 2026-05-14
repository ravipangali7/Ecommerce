"""
SMTP backend that trusts public CAs via certifi.

Fixes ``SSL: CERTIFICATE_VERIFY_FAILED`` on macOS / some venvs where
``ssl.create_default_context()`` does not pick up a usable CA store for
STARTTLS (e.g. smtp.gmail.com:587).
"""

from __future__ import annotations

import ssl

import certifi
from django.core.mail.backends.smtp import EmailBackend as DjangoSmtpEmailBackend
from django.utils.functional import cached_property


class CertifiEmailBackend(DjangoSmtpEmailBackend):
    @cached_property
    def ssl_context(self):
        if self.ssl_certfile or self.ssl_keyfile:
            ssl_context = ssl.SSLContext(protocol=ssl.PROTOCOL_TLS_CLIENT)
            ssl_context.load_cert_chain(self.ssl_certfile, self.ssl_keyfile)
            return ssl_context
        return ssl.create_default_context(cafile=certifi.where())
