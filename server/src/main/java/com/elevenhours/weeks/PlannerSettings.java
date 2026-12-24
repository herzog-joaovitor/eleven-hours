package com.elevenhours.weeks;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param searches searches run side by side for one week
 * @param rounds rounds in each search
 * @param queue weeks that may wait for their turn
 * @param perHour new weeks one visitor may ask for in an hour. Saved weeks are free.
 * @param allowedOrigins the sites that may call this server from a browser
 */
@Validated
@ConfigurationProperties("planner")
public record PlannerSettings(
    @Min(1) int searches,
    @Min(1) int rounds,
    @Min(1) int queue,
    @Min(1) int perHour,
    @NotEmpty List<String> allowedOrigins) {}
