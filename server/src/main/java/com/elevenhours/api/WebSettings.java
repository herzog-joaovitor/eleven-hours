package com.elevenhours.api;

import com.elevenhours.weeks.PlannerSettings;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
class WebSettings implements WebMvcConfigurer {
  private final PlannerSettings settings;

  WebSettings(PlannerSettings settings) {
    this.settings = settings;
  }

  @Override
  public void addCorsMappings(CorsRegistry registry) {
    registry
        .addMapping("/api/**")
        .allowedOrigins(settings.allowedOrigins().toArray(String[]::new))
        .allowedMethods("GET");
  }
}
