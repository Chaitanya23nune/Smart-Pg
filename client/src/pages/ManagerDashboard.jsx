import { useEffect, useState } from 'react';
import {
  Container,
  Row,
  Col,
  Card,
  Table,
  Button,
  Form,
  Modal,
  Alert,
  Badge,
} from 'react-bootstrap';
import AppNavbar from '../components/AppNavbar';
import api from '../api';

export default function ManagerDashboard() {
  const [dash, setDash] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [selRoom, setSelRoom] = useState('');
  const [residents, setResidents] = useState([]);
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attRows, setAttRows] = useState({});
  const [bills, setBills] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [showRes, setShowRes] = useState(false);
  const [showBill, setShowBill] = useState(false);
  const [resForm, setResForm] = useState({ name: '', email: '', password: '' });
  const [billForm, setBillForm] = useState({
    periodStart: '',
    periodEnd: '',
    totalAmount: '',
    totalUnits: '',
    previousReading: '',
    currentReading: '',
  });

  const loadRooms = async () => {
    const { data } = await api.get('/manager/rooms');
    setRooms(data);
  };

  const loadDash = async () => {
    const { data } = await api.get('/manager/dashboard');
    setDash(data);
  };

  const loadResidents = async (roomId) => {
    if (!roomId) {
      setResidents([]);
      return;
    }
    const { data } = await api.get(`/manager/rooms/${roomId}/residents`);
    setResidents(data);
    const { data: existing } = await api.get('/manager/attendance', { params: { roomId, date: attDate } });
    const map = {};
    data.forEach((u) => {
      const uid = String(u._id);
      const row = existing.find((r) => String(r.userId) === uid || String(r.userId?._id) === uid);
      map[u._id] = row ? row.present : true;
    });
    setAttRows(map);
  };

  const loadBills = async () => {
    const params = selRoom ? { roomId: selRoom } : {};
    const { data } = await api.get('/manager/bills', { params });
    setBills(data);
  };

  const refresh = async () => {
    setErr('');
    try {
      await loadDash();
      await loadRooms();
      await loadBills();
      if (selRoom) await loadResidents(selRoom);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load');
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selRoom) loadResidents(selRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selRoom]);

  useEffect(() => {
    if (selRoom) loadResidents(selRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attDate]);

  useEffect(() => {
    loadBills();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selRoom]);

  const saveAttendance = async () => {
    if (!selRoom) return;
    setMsg('');
    try {
      const entries = Object.entries(attRows).map(([userId, present]) => ({ userId, present }));
      await api.post('/manager/attendance', { roomId: selRoom, date: attDate, entries });
      setMsg('Attendance saved.');
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  const addResident = async (e) => {
    e.preventDefault();
    if (!selRoom) return;
    setMsg('');
    try {
      await api.post('/manager/residents', { ...resForm, roomId: selRoom });
      setShowRes(false);
      setResForm({ name: '', email: '', password: '' });
      setMsg('Resident added.');
      await loadResidents(selRoom);
      await loadRooms();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  const calcBill = async (e) => {
    e.preventDefault();
    if (!selRoom) return;
    setMsg('');
    try {
      const body = {
        roomId: selRoom,
        periodStart: billForm.periodStart,
        periodEnd: billForm.periodEnd,
      };
      if (billForm.totalAmount !== '') body.totalAmount = Number(billForm.totalAmount);
      if (billForm.totalUnits !== '') body.totalUnits = Number(billForm.totalUnits);
      if (billForm.previousReading !== '') body.previousReading = Number(billForm.previousReading);
      if (billForm.currentReading !== '') body.currentReading = Number(billForm.currentReading);
      const { data } = await api.post('/manager/bills/calculate', body);
      setShowBill(false);
      setMsg(
        `${data.meta?.amountSource === 'tiered-tariff' ? 'Tiered tariff used. ' : ''}${
          data.meta?.usedDefaultFullAttendance
            ? 'Bill calculated (no attendance in period — full days for all).'
            : 'Bill calculated from attendance.'
        }`
      );
      loadBills();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  return (
    <>
      <AppNavbar title="Manager dashboard" />
      <Container fluid className="px-4 pb-5">
        {msg && (
          <Alert variant="success" dismissible onClose={() => setMsg('')}>
            {msg}
          </Alert>
        )}
        {err && (
          <Alert variant="danger" dismissible onClose={() => setErr('')}>
            {err}
          </Alert>
        )}

        <Row className="g-3 mb-4">
          {dash && (
            <>
              <Col md={4}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Rooms</div>
                    <div className="fs-3 fw-bold">{dash.rooms}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={4}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Active residents</div>
                    <div className="fs-3 fw-bold">{dash.residents}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={4}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Attendance rows today</div>
                    <div className="fs-3 fw-bold">{dash.attendanceMarkedToday}</div>
                  </Card.Body>
                </Card>
              </Col>
            </>
          )}
        </Row>

        <Row className="g-4">
          <Col lg={6}>
            <Card className="eb-card text-light">
              <Card.Body>
                <h5 className="mb-3">Room &amp; attendance</h5>
                <Form.Group className="mb-2">
                  <Form.Label>Room</Form.Label>
                  <Form.Select value={selRoom} onChange={(e) => setSelRoom(e.target.value)}>
                    <option value="">Select room</option>
                    {rooms.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.code} ({r.occupantCount} residents)
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Form.Group className="mb-3">
                  <Form.Label>Date</Form.Label>
                  <Form.Control type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
                </Form.Group>
                {!selRoom && <p className="text-muted-custom small">Select a room to mark attendance.</p>}
                {selRoom && (
                  <>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small text-muted-custom">Residents</span>
                      <Button size="sm" className="btn-eb-primary" onClick={() => setShowRes(true)}>
                        Add resident
                      </Button>
                    </div>
                    <Table striped bordered hover size="sm" responsive className="eb-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Present</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {residents.map((u) => (
                          <tr key={u._id}>
                            <td>{u.name}</td>
                            <td>
                              <Form.Check
                                type="switch"
                                checked={!!attRows[u._id]}
                                onChange={(e) => setAttRows({ ...attRows, [u._id]: e.target.checked })}
                              />
                            </td>
                            <td>
                              <Button
                                size="sm"
                                variant="outline-warning"
                                onClick={async () => {
                                  if (!confirm('Deactivate this resident?')) return;
                                  try {
                                    await api.delete(`/manager/residents/${u._id}`);
                                    setMsg('Resident removed.');
                                    await loadResidents(selRoom);
                                    await loadRooms();
                                  } catch (ex) {
                                    setErr(ex.response?.data?.message || 'Failed');
                                  }
                                }}
                              >
                                Remove
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                    <Button className="btn-eb-primary" onClick={saveAttendance} disabled={!residents.length}>
                      Save attendance
                    </Button>
                  </>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={6}>
            <Card className="eb-card text-light">
              <Card.Body>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="mb-0">Bills (selected room)</h5>
                  <Button
                    size="sm"
                    className="btn-eb-primary"
                    disabled={!selRoom}
                    onClick={() => setShowBill(true)}
                  >
                    Calculate bill
                  </Button>
                </div>
                {!selRoom && <p className="text-muted-custom small">Select a room to view or generate bills.</p>}
                <Table striped bordered hover size="sm" responsive className="eb-table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Total</th>
                      <th>Lines</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bills.map((b) => (
                        <tr key={b._id}>
                          <td>
                            {b.periodStart} → {b.periodEnd}
                          </td>
                          <td>₹{b.totalAmount}</td>
                          <td className="small">
                            {b.totalUnits > 0 && <div>Usage units: {b.totalUnits}</div>}
                            {b.amountSource && <div>Source: {b.amountSource}</div>}
                            {b.lines?.map((l) => (
                              <div key={l.userId}>
                                {l.name}: ₹{l.shareAmount} <Badge bg="secondary">{l.daysPresent}d</Badge>
                              </div>
                            ))}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <Modal show={showRes} onHide={() => setShowRes(false)} centered dialogClassName="eb-modal-shell" backdropClassName="eb-modal-backdrop" contentClassName="eb-modal-panel eb-card text-light">
          <Modal.Header closeButton closeVariant="white">
            <Modal.Title>Add resident to room</Modal.Title>
          </Modal.Header>
          <Form onSubmit={addResident}>
            <Modal.Body>
              <Form.Group className="mb-2">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  value={resForm.name}
                  onChange={(e) => setResForm({ ...resForm, name: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  value={resForm.email}
                  onChange={(e) => setResForm({ ...resForm, email: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Password</Form.Label>
                <Form.Control
                  type="password"
                  value={resForm.password}
                  onChange={(e) => setResForm({ ...resForm, password: e.target.value })}
                  required
                  minLength={6}
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" type="button" onClick={() => setShowRes(false)}>
                Cancel
              </Button>
              <Button type="submit" className="btn-eb-primary">
                Save
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

        <Modal show={showBill} onHide={() => setShowBill(false)} centered dialogClassName="eb-modal-shell" backdropClassName="eb-modal-backdrop" contentClassName="eb-modal-panel eb-card text-light">
          <Modal.Header closeButton closeVariant="white">
            <Modal.Title>Calculate bill for room</Modal.Title>
          </Modal.Header>
          <Form onSubmit={calcBill}>
            <Modal.Body>
              <Form.Group className="mb-2">
                <Form.Label>Period start</Form.Label>
                <Form.Control
                  type="date"
                  value={billForm.periodStart}
                  onChange={(e) => setBillForm({ ...billForm, periodStart: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Period end</Form.Label>
                <Form.Control
                  type="date"
                  value={billForm.periodEnd}
                  onChange={(e) => setBillForm({ ...billForm, periodEnd: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Total ₹ (optional)</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={billForm.totalAmount}
                  onChange={(e) => setBillForm({ ...billForm, totalAmount: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Previous meter reading (optional)</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={billForm.previousReading}
                  onChange={(e) => setBillForm({ ...billForm, previousReading: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Current meter reading (optional)</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={billForm.currentReading}
                  onChange={(e) => setBillForm({ ...billForm, currentReading: e.target.value })}
                />
                {billForm.previousReading !== '' && billForm.currentReading !== '' && (
                  <div className="small text-muted-custom mt-1">
                    Usage units (current - previous):{' '}
                    {Math.max(0, Number(billForm.currentReading) - Number(billForm.previousReading))}
                  </div>
                )}
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Total units (kWh) — used for tiered tariff when total ₹ is empty</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={billForm.totalUnits}
                  onChange={(e) => setBillForm({ ...billForm, totalUnits: e.target.value })}
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" type="button" onClick={() => setShowBill(false)}>
                Cancel
              </Button>
              <Button type="submit" className="btn-eb-primary">
                Calculate
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>
      </Container>
    </>
  );
}
