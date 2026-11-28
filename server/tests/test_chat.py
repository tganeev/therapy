from uuid import uuid4

from fastapi import status


def test_patient_sends_and_reads_own_messages(client, patient_user, patient_headers) -> None:
    created = client.post(
        "/api/v1/patient/messages",
        headers=patient_headers,
        json={"body": "  Здравствуйте!  "},
    )
    assert created.status_code == status.HTTP_201_CREATED
    assert created.json()["body"] == "Здравствуйте!"
    assert created.json()["sender_id"] == str(patient_user.id)
    assert created.json()["sender_role"] == "patient"

    messages = client.get("/api/v1/patient/messages", headers=patient_headers)
    assert messages.status_code == status.HTTP_200_OK
    assert [item["body"] for item in messages.json()] == ["Здравствуйте!"]


def test_doctor_exchanges_messages_with_patient(
    client, doctor, doctor_headers, patient_user, patient_headers
) -> None:
    patient_message = client.post(
        "/api/v1/patient/messages",
        headers=patient_headers,
        json={"body": "У меня вопрос по упражнениям"},
    )
    doctor_message = client.post(
        f"/api/v1/doctor/patients/{patient_user.id}/messages",
        headers=doctor_headers,
        json={"body": "Отвечаю вам"},
    )
    assert patient_message.status_code == status.HTTP_201_CREATED
    assert doctor_message.status_code == status.HTTP_201_CREATED
    assert doctor_message.json()["sender_id"] == str(doctor.id)
    assert doctor_message.json()["sender_role"] == "doctor"

    doctor_history = client.get(
        f"/api/v1/doctor/patients/{patient_user.id}/messages",
        headers=doctor_headers,
    )
    assert [item["body"] for item in doctor_history.json()] == [
        "У меня вопрос по упражнениям",
        "Отвечаю вам",
    ]

    chats = client.get("/api/v1/doctor/chats", headers=doctor_headers)
    assert chats.status_code == status.HTTP_200_OK
    thread = next(item for item in chats.json() if item["patient_id"] == str(patient_user.id))
    assert thread["last_message"]["body"] == "Отвечаю вам"


def test_patient_cannot_use_doctor_chat_endpoints(client, patient_headers, patient_user) -> None:
    response = client.get(
        f"/api/v1/doctor/patients/{patient_user.id}/messages",
        headers=patient_headers,
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_doctor_cannot_use_patient_chat_endpoints(client, doctor_headers) -> None:
    response = client.get("/api/v1/patient/messages", headers=doctor_headers)
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_doctor_chat_requires_existing_patient(client, doctor_headers) -> None:
    response = client.get(
        f"/api/v1/doctor/patients/{uuid4()}/messages",
        headers=doctor_headers,
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_empty_message_rejected(client, patient_headers) -> None:
    response = client.post(
        "/api/v1/patient/messages",
        headers=patient_headers,
        json={"body": "   "},
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
