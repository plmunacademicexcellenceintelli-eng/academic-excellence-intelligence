# AEI web server image (Render). PHP 8.2 + Apache + PostgreSQL driver (Supabase).
# Database settings come from environment variables (see .env.example and config/config.env.php);
# no settings file with a password is ever part of the image.

FROM php:8.2-apache

RUN apt-get update && apt-get install -y \
    libpq-dev \
    && docker-php-ext-install pdo pdo_pgsql \
    && a2enmod rewrite headers \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Production PHP settings: no error details on screen, PHP version not announced.
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf 'expose_php = Off\ndisplay_errors = Off\nlog_errors = On\n' > "$PHP_INI_DIR/conf.d/zz-aei.ini"

# Apache protection: no folder listings; config, includes and scripts never served; hidden files and
# database/documentation file types denied (docker/apache-security.conf).
# (zz- so it loads after Debian's own security.conf, which would otherwise reset ServerTokens.)
COPY docker/apache-security.conf /etc/apache2/conf-available/zz-aei-security.conf
RUN a2enconf zz-aei-security

WORKDIR /var/www/html

COPY . /var/www/html/

# Second safety net (in case .dockerignore is missing): no real settings file and no build-only folders in the
# web root. Files belong to root and are only readable by Apache, so the web server cannot change the code.
RUN rm -rf /var/www/html/config/config.php /var/www/html/docker /var/www/html/.git /var/www/html/database /var/www/html/docs \
    && chown -R root:www-data /var/www/html \
    && chmod -R u=rwX,g=rX,o= /var/www/html
