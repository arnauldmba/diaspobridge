package com.diasporabridge.backend.trip;

import com.diasporabridge.backend.trip.entity.TransporterTrip;
import com.diasporabridge.backend.trip.repo.TransporterTripRepository;
import com.diasporabridge.backend.trip.service.TransporterTripServiceImpl;
import com.diasporabridge.backend.user.entity.User;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TransporterTripServiceImplTest {
    private final TransporterTripRepository repository = mock(TransporterTripRepository.class);
    private final TransporterTripServiceImpl service = new TransporterTripServiceImpl(repository);
    private final TransporterTrip trip = TransporterTrip.builder()
        .originCity("Berlin").originCountry("DE").destCity("Douala").destCountry("CM")
        .departDate(LocalDate.now().plusDays(1))
        .maxWeightKg(new BigDecimal("0.01")).pricePerKg(new BigDecimal("0.010")).build();

    @Test
    void acceptsSmallestPositiveAmountsAndTrailingZeroes() {
        service.createTrip(trip, new User());
        verify(repository).save(trip);
    }

    @ParameterizedTest
    @CsvSource({"0,1", "-1,1", "1,0", "1,-1", "1.001,1", "1,1.001", "1000,1", "1,1000000", ",1", "1,"})
    void rejectsInvalidAmounts(BigDecimal weight, BigDecimal price) {
        trip.setMaxWeightKg(weight);
        trip.setPricePerKg(price);
        assertRejected();
    }

    @Test
    void rejectsIdenticalCities() {
        trip.setDestCity(" BERLIN ");
        trip.setDestCountry("DE");
        assertRejected();
    }

    private void assertRejected() {
        assertThatThrownBy(() -> service.createTrip(trip, new User()))
            .isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        verifyNoInteractions(repository);
    }
}
