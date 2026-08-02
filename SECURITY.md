# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a vulnerability

Please open a private security advisory on GitHub or contact the maintainer
directly. Do not file public issues for sensitive disclosures.

## Parameter handling

Query parameters may contain emails, tokens, identifiers, or business data.
This library:

- Uses parameters for fingerprinting and metrics
- Redacts parameter values from default violation reports
- Avoids printing raw parameter payloads unless an explicit detailed mode is enabled in a future release

If you discover a path that leaks sensitive parameter values by default,
treat it as a security issue.
