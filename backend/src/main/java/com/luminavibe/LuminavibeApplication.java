package com.luminavibe;

import jakarta.annotation.PostConstruct;
import org.modelmapper.ModelMapper;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import java.util.TimeZone;

@SpringBootApplication
public class LuminavibeApplication {

	@PostConstruct
	public void init() {
		TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
	}

	public static void main(String[] args) {
		TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
		SpringApplication.run(LuminavibeApplication.class, args);
		
		System.out.println("LuminaVibe , An Social Media App !");
		System.out.println("Runs Sucessfully ...");
	}

	@Bean
	public ModelMapper modelMapper() {
		return new ModelMapper();
	}

}

