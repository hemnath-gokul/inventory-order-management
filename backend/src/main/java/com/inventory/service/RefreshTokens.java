package com.inventory.service;

import com.inventory.config.JwtProperties;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * Makes renewal tokens. The first one is random. Each next one is calculated from the one before with a
 * server key, so the server can send it a second time without ever storing it. Only digests are stored.
 */
@Component
public class RefreshTokens {

    private static final String KEY_LABEL = "stockledger refresh rotation v1";
    private static final String HMAC = "HmacSHA256";
    private static final int TOKEN_BYTES = 32;
    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{43}");

    private final SecureRandom random = new SecureRandom();
    private final byte[] rotationKey;

    public RefreshTokens(JwtProperties jwtProperties) {
        String secret = jwtProperties.getSecret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET must be configured and non-blank");
        }
        this.rotationKey = hmac(secret.getBytes(StandardCharsets.UTF_8), KEY_LABEL);
    }

    public String first() {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        return encode(bytes);
    }

    public String next(String token, long sessionId, int nextGeneration) {
        return encode(hmac(rotationKey, token + "|" + sessionId + "|" + nextGeneration));
    }

    public String digest(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }

    public boolean matches(String token, String storedDigest) {
        return MessageDigest.isEqual(
                digest(token).getBytes(StandardCharsets.US_ASCII), storedDigest.getBytes(StandardCharsets.US_ASCII));
    }

    public static boolean looksValid(String token) {
        return token != null && TOKEN.matcher(token).matches();
    }

    private static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static byte[] hmac(byte[] key, String text) {
        try {
            Mac mac = Mac.getInstance(HMAC);
            mac.init(new SecretKeySpec(key, HMAC));
            return mac.doFinal(text.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(HMAC + " not available", ex);
        }
    }
}
