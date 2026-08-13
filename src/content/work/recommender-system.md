---
title: EquitiesProcessor
summary: Leading modernization of the equities market data platform from Perl to Java + Spark, 45M–60M asset-level records daily.
stack: ["Java 21", "Spring Boot", "Apache Spark", "Sybase"]
role: Associate | SDE 2 — Morgan Stanley
year: 2026
order: 1
---

## Overview

Currently leading the modernization of legacy equity market data workflows from Perl + AutoSys to Java (Spring Boot) + Spark, handling 15M+ asset-level records per run (roughly 45M–60M daily) while cutting multi-hour batch jobs down to minutes. Started this project as a Wissen Technology consultant on the account; now own it directly as a full-time Morgan Stanley engineer.

## What I own

- Designed ETF decomposition logic onboarding 100+ crypto ETFs to enable constituent-level trade transparency.
- Improved equity swap basket pricing through better market data sourcing, with multi-billion dollar notional exposure impact and region-specific execution logic.
- Accelerated listed equities settlement processing from T+2 to T+1, aligning trade workflows with updated market settlement timelines.

## The hard part

Rewriting a legacy Perl + AutoSys system without a spec meant reverse-engineering years of accumulated business logic before any of it could be trusted in Spark — and doing it through a change in employer without losing continuity on the project.
