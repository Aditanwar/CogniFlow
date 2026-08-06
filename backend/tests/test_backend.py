import os
import pytest
from app.tools.custom_tools import calculator, get_time, read_file
from app.config.settings import settings

def test_calculator_basic():
    # Test simple multiplication
    res = calculator.invoke("12 * 45")
    assert "540" in res

def test_calculator_complex():
    # Test order of operations and division
    res = calculator.invoke("(234 * 44) / 3")
    assert "3432" in res

def test_calculator_sqrt():
    # Test sqrt function
    res = calculator.invoke("sqrt(25) + 10")
    assert "15" in res

def test_calculator_error():
    # Test syntactically invalid input
    res = calculator.invoke("invalid_code(12)")
    assert "Error" in res

def test_get_time():
    res = get_time.invoke("")
    assert "UTC" in res
    assert ":" in res

def test_read_file_not_found():
    # Test behavior when a non-existent file is requested
    res = read_file.invoke("imaginary_file_xyz.txt")
    assert "Error" in res
    assert "not found" in res.lower()

def test_settings_loaded():
    assert settings.AGENT_MAX_ITERATIONS == 10
    assert settings.AGENT_TIMEOUT_SECONDS == 30.0
