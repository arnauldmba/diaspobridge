package com.diasporabridge.backend.trip;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.diasporabridge.backend.common.exception.GlobalExceptionHandler;
import com.diasporabridge.backend.security.SecurityConfig;
import com.diasporabridge.backend.security.jwt.SecParams;
import com.diasporabridge.backend.trip.controller.TransporterTripRestController;
import com.diasporabridge.backend.trip.repo.TransporterTripRepository;
import com.diasporabridge.backend.trip.service.TransporterTripServiceImpl;
import com.diasporabridge.backend.user.entity.User;
import com.diasporabridge.backend.user.repo.UsersRepository;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Optional;
import java.util.Date;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.*;
import org.springframework.http.*;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@SpringBootTest(classes = TransporterTripRestControllerTest.Config.class,
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"server.address=127.0.0.1", "app.cors.allowed-origins=http://localhost"})
class TransporterTripRestControllerTest {
    @Configuration
    @EnableAutoConfiguration(exclude = DataSourceAutoConfiguration.class)
    @Import({SecurityConfig.class, TransporterTripRestController.class,
        TransporterTripServiceImpl.class, GlobalExceptionHandler.class})
    static class Config {}

    @MockitoBean AuthenticationManager authenticationManager;
    @MockitoBean UsersRepository users;
    @MockitoBean TransporterTripRepository trips;
    @Autowired TestRestTemplate http;

    private static final String VALID = """
        {"originCity":"Berlin","originCountry":"DE","destCity":"Douala","destCountry":"CM",
         "departDate":"2099-12-01","pricePerKg":999999.99,"maxWeightKg":999.99}
        """;

    private ResponseEntity<String> post(String body, boolean active, long lifetimeMillis) {
        var user = new User();
        user.setIsActive(active);
        String email = "test@example.invalid";
        when(users.findActiveByEmailIgnoreCase(email)).thenReturn(Optional.of(user));
        String token = JWT.create().withSubject(email).withArrayClaim("roles", new String[]{"USER"})
            .withExpiresAt(new Date(System.currentTimeMillis() + lifetimeMillis))
            .sign(Algorithm.HMAC256(SecParams.SECRET));
        var headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return http.postForEntity("/api/trip", new HttpEntity<>(body, headers), String.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"originCountry\":\"DE\",", ",\"destCountry\":\"CM\""})
    void missingCountryReturnsBadRequest(String fragment) {
        var response = post(VALID.replace(fragment, ""), true, 60000);
        verify(users, times(2)).findActiveByEmailIgnoreCase("test@example.invalid");
        verifyNoInteractions(trips);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isNullOrEmpty();
    }

    @Test
    void validTripReachesRepository() {
        assertThat(post(VALID, true, 60000).getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(trips).save(any());
    }

    @Test
    void expiredSession() {
        assertThat(post(VALID, true, -60000).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        verifyNoInteractions(trips);
    }

    @Test
    void disabledUser() {
        assertThat(post(VALID, false, 60000).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(trips);
    }

    @Test
    void anonymousPostStillBlocked() {
        assertThat(http.postForEntity("/api/trip", VALID, String.class).getStatusCode())
            .isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(trips);
    }
}
