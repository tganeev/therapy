def test_only_current_date_default_and_update(
    client,
    doctor_headers,
    patient_headers,
):
    response = client.get(
        "/api/v1/doctor/settings/only-current-date",
        headers=doctor_headers,
    )
    assert response.status_code == 200
    assert response.json() == {"only_current_date": True}

    response = client.put(
        "/api/v1/doctor/settings/only-current-date",
        headers=doctor_headers,
        json={"only_current_date": False},
    )
    assert response.status_code == 200
    assert response.json() == {"only_current_date": False}

    response = client.get(
        "/api/v1/doctor/settings/only-current-date",
        headers=doctor_headers,
    )
    assert response.json() == {"only_current_date": False}

    overview = client.get("/api/v1/patient/overview", headers=patient_headers)
    assert overview.status_code == 200
    assert overview.json()["only_current_date"] is False
