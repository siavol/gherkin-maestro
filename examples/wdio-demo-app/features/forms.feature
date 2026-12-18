Feature: Form components
  The Forms tab shows a text field that echoes what is typed into it, and a
  switch whose label says which way it will turn.

  Scenario: Typed text is echoed back
    Given the user is on the forms screen
    When the user types "Hello Maestro" in the text field
    Then the echo shows "Hello Maestro"

  Scenario: The switch can be turned on
    Given the user is on the forms screen
    When the user turns the switch on
    Then the user sees "Click to turn the switch OFF"
