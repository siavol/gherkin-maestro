# Feature: Logging in

A user logs in from the Login tab with an e-mail address and a password.
The app accepts any valid address with a password of at least 8 characters.

## Scenario: A user logs in with valid credentials

* Given the user is on the login screen
* When the user logs in as "user@example.com" with password "secret123"
* Then the user sees "You are logged in!"

## Scenario: A short password is rejected

* Given the user is on the login screen
* When the user logs in as "user@example.com" with password "short"
* Then the user sees "Please enter at least 8 characters"
