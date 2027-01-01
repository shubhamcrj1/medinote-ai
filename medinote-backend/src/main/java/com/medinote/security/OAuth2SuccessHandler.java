package com.medinote.security;

import com.medinote.domain.Role;
import com.medinote.domain.User;
import com.medinote.repository.UserRepository;
import com.medinote.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.util.UUID;

@Component
public class OAuth2SuccessHandler extends SimpleUrlAuthenticationSuccessHandler {

    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final AuditService auditService;
    private final String frontendRedirectUri;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public OAuth2SuccessHandler(
            UserRepository userRepository,
            JwtService jwtService,
            AuditService auditService,
            @Value("${medinote.oauth2.frontend-redirect-uri:http://localhost:5173}") String frontendRedirectUri
    ) {
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.auditService = auditService;
        this.frontendRedirectUri = frontendRedirectUri;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException {
        OAuth2User oauthUser = (OAuth2User) authentication.getPrincipal();
        String email = oauthUser.getAttribute("email");
        String name = oauthUser.getAttribute("name");
        if (email == null || email.isBlank()) {
            response.sendError(HttpServletResponse.SC_BAD_REQUEST, "Google account email not provided");
            return;
        }

        String normalizedEmail = email.toLowerCase();
        User user = userRepository.findByEmail(normalizedEmail).orElseGet(() -> {
            User created = new User(
                    normalizedEmail,
                    encoder.encode(UUID.randomUUID().toString()),
                    name != null && !name.isBlank() ? name : normalizedEmail,
                    Role.PATIENT,
                    null
            );
            return userRepository.save(created);
        });

        auditService.log(user, "USER_OAUTH2_LOGIN", "USER", String.valueOf(user.getId()), "Google OAuth2");
        String token = jwtService.generateToken(user.getId(), user.getEmail(), user.getRole());

        String targetUrl = UriComponentsBuilder.fromUriString(frontendRedirectUri)
                .queryParam("oauth_token", token)
                .queryParam("uid", user.getId())
                .queryParam("email", user.getEmail())
                .queryParam("name", user.getFullName())
                .queryParam("role", user.getRole().name())
                .build()
                .encode()
                .toUriString();

        getRedirectStrategy().sendRedirect(request, response, targetUrl);
    }
}
