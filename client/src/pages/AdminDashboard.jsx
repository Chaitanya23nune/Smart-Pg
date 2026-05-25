import { useEffect, useState } from 'react';
import {
  Container,
  Row,
  Col,
  Card,
  Table,
  Button,
  Modal,
  Form,
  Badge,
  Tabs,
  Tab,
  Alert,
} from 'react-bootstrap';
import AppNavbar from '../components/AppNavbar';
import api from '../api';

const DEFAULT_TARIFF_TEXT = '100:5\n300:7\ninf:9';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [managers, setManagers] = useState([]);
  const [residents, setResidents] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [bills, setBills] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    setErr('');
    try {
      const [s, m, r, rm, b] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/managers'),
        api.get('/admin/residents'),
        api.get('/admin/rooms'),
        api.get('/admin/bills'),
      ]);
      setStats(s.data);
      setManagers(m.data);
      setResidents(r.data);
      setRooms(rm.data);
      setBills(b.data);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const [showMgr, setShowMgr] = useState(false);
  const [showRes, setShowRes] = useState(false);
  const [showRoom, setShowRoom] = useState(false);
  const [showBill, setShowBill] = useState(false);

  const [mgrForm, setMgrForm] = useState({ name: '', email: '', password: '' });
  const [resForm, setResForm] = useState({ name: '', email: '', password: '', roomId: '' });
  const [roomForm, setRoomForm] = useState({
    code: '',
    name: '',
    floor: '',
    capacity: 4,
    monthlyEbAmount: '',
    defaultMonthlyUnits: '',
    tariffSlabsText: DEFAULT_TARIFF_TEXT,
  });
  const [billForm, setBillForm] = useState({
    roomId: '',
    periodStart: '',
    periodEnd: '',
    totalAmount: '',
    totalUnits: '',
    previousReading: '',
    currentReading: '',
  });

  const addManager = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await api.post('/admin/managers', mgrForm);
      setShowMgr(false);
      setMgrForm({ name: '', email: '', password: '' });
      setMsg('Manager added.');
      load();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  const addResident = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const body = { ...resForm };
      if (!body.roomId) delete body.roomId;
      await api.post('/admin/residents', body);
      setShowRes(false);
      setResForm({ name: '', email: '', password: '', roomId: '' });
      setMsg('Resident added.');
      load();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  const addRoom = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await api.post('/admin/rooms', {
        ...roomForm,
        monthlyEbAmount: roomForm.monthlyEbAmount === '' ? 0 : Number(roomForm.monthlyEbAmount),
        defaultMonthlyUnits: roomForm.defaultMonthlyUnits === '' ? 0 : Number(roomForm.defaultMonthlyUnits),
        capacity: Number(roomForm.capacity) || 4,
      });
      setShowRoom(false);
      setRoomForm({
        code: '',
        name: '',
        floor: '',
        capacity: 4,
        monthlyEbAmount: '',
        defaultMonthlyUnits: '',
        tariffSlabsText: DEFAULT_TARIFF_TEXT,
      });
      setMsg('Room created.');
      load();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

const calcBill = async (e) => {
  e.preventDefault();
  setErr('');
  setMsg('');

  const body = {
    roomId: billForm.roomId,
    periodStart: billForm.periodStart,
    periodEnd: billForm.periodEnd,
    totalUnits: Number(billForm.totalUnits) || 0,
  };

  console.log("FINAL BODY:", body); // 🔥 IMPORTANT

  try {
    const { data } = await api.post('/admin/bills/calculate', body);

    setShowBill(false);
    setMsg("Bill calculated successfully!");
    load();

  } catch (ex) {
  console.error("BACKEND ERROR:", ex.response?.data); // 👈 ADD HERE
  setErr(ex.response?.data?.message || 'Failed');
}
};

  const assignRoom = async (userId, roomId) => {
    setErr('');
    try {
      await api.patch(`/admin/residents/${userId}/room`, { roomId });
      setMsg('Room assignment updated.');
      load();
    } catch (ex) {
      setErr(ex.response?.data?.message || 'Failed');
    }
  };

  return (
    <>
      <AppNavbar title="Admin dashboard" />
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
          {stats && (
            <>
              <Col md={3}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Residents</div>
                    <div className="fs-3 fw-bold">{stats.residents}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Managers</div>
                    <div className="fs-3 fw-bold">{stats.managers}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Rooms</div>
                    <div className="fs-3 fw-bold">{stats.rooms}</div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={3}>
                <Card className="eb-card text-light h-100">
                  <Card.Body>
                    <div className="text-muted-custom small">Bills generated</div>
                    <div className="fs-3 fw-bold">{stats.bills}</div>
                  </Card.Body>
                </Card>
              </Col>
            </>
          )}
        </Row>

        <Tabs defaultActiveKey="rooms" className="mb-3">
          <Tab eventKey="rooms" title="Rooms">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Rooms</h5>
              <Button size="sm" className="btn-eb-primary" onClick={() => setShowRoom(true)}>
                Add room
              </Button>
            </div>
            <Table striped bordered hover responsive size="sm" className="eb-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Floor</th>
                  <th>Monthly EB (₹)</th>
                  <th>Monthly units</th>
                  <th>Tariff slabs</th>
                  <th>Occupants</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => (
                  <tr key={r._id}>
                    <td>{r.code}</td>
                    <td>{r.floor}</td>
                    <td>{r.monthlyEbAmount}</td>
                    <td>{r.defaultMonthlyUnits || 0}</td>
                    <td className="small">
                      {(r.tariffSlabs || []).map((s, i) => (
                        <div key={`${r._id}-slab-${i}`}>
                          {s.uptoUnits == null ? 'Above previous limit' : `Up to ${s.uptoUnits}`} @ ₹{s.ratePerUnit}/u
                        </div>
                      ))}
                    </td>
                    <td>{r.occupantCount}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline-danger"
                        disabled={r.occupantCount > 0}
                        onClick={async () => {
                          if (!confirm('Delete room?')) return;
                          try {
                            await api.delete(`/admin/rooms/${r._id}`);
                            setMsg('Room removed.');
                            load();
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
          </Tab>

          <Tab eventKey="residents" title="Residents">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Residents</h5>
              <Button size="sm" className="btn-eb-primary" onClick={() => setShowRes(true)}>
                Add resident
              </Button>
            </div>
            <Table striped bordered hover responsive size="sm" className="eb-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Room</th>
                  <th>Assign</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {residents.map((u) => (
                  <tr key={u._id}>
                    <td>
                      {u.name}{' '}
                      {!u.isActive && <Badge bg="secondary">inactive</Badge>}
                    </td>
                    <td>{u.email}</td>
                    <td>{u.room?.code || '—'}</td>
                    <td style={{ minWidth: 140 }}>
                      <Form.Select
                        size="sm"
                        value={u.room?._id || ''}
                        onChange={(e) => e.target.value && assignRoom(u._id, e.target.value)}
                      >
                        <option value="">Select room</option>
                        {rooms.map((r) => (
                          <option key={r._id} value={r._id}>
                            {r.code}
                          </option>
                        ))}
                      </Form.Select>
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline-warning"
                        disabled={!u.isActive}
                        onClick={async () => {
                          if (!confirm('Deactivate resident?')) return;
                          try {
                            await api.delete(`/admin/residents/${u._id}`);
                            setMsg('Resident removed.');
                            load();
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
          </Tab>

          <Tab eventKey="managers" title="Managers">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Managers</h5>
              <Button size="sm" className="btn-eb-primary" onClick={() => setShowMgr(true)}>
                Add manager
              </Button>
            </div>
            <Table striped bordered hover responsive size="sm" className="eb-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {managers.map((u) => (
                  <tr key={u._id}>
                    <td>
                      {u.name}{' '}
                      {!u.isActive && <Badge bg="secondary">inactive</Badge>}
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline-warning"
                        disabled={!u.isActive}
                        onClick={async () => {
                          if (!confirm('Deactivate manager?')) return;
                          try {
                            await api.delete(`/admin/managers/${u._id}`);
                            setMsg('Manager deactivated.');
                            load();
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
          </Tab>

          <Tab eventKey="bills" title="EB bills">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Recent bills</h5>
              <Button size="sm" className="btn-eb-primary" onClick={() => setShowBill(true)}>
                Calculate bill
              </Button>
            </div>
            <Table striped bordered hover responsive size="sm" className="eb-table">
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Period</th>
                  <th>Total ₹</th>
                  <th>Shares</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b._id}>
                    <td>{b.roomId?.code}</td>
                    <td>
                      {b.periodStart} → {b.periodEnd}
                    </td>
                    <td>{b.totalAmount}</td>
                    <td className="small">
                      {b.totalUnits > 0 && <div>Usage units: {b.totalUnits}</div>}
                      {b.amountSource && <div>Source: {b.amountSource}</div>}
                      {b.lines?.map((l) => (
                        <div key={l.userId}>
                          {l.name}: ₹{l.shareAmount} ({l.daysPresent}d)
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>
        </Tabs>

        <Modal show={showMgr} onHide={() => setShowMgr(false)} centered dialogClassName="eb-modal-shell" backdropClassName="eb-modal-backdrop" contentClassName="eb-modal-panel eb-card text-light">
          <Modal.Header closeButton closeVariant="white">
            <Modal.Title>Add manager</Modal.Title>
          </Modal.Header>
          <Form onSubmit={addManager}>
            <Modal.Body>
              <Form.Group className="mb-2">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  value={mgrForm.name}
                  onChange={(e) => setMgrForm({ ...mgrForm, name: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  value={mgrForm.email}
                  onChange={(e) => setMgrForm({ ...mgrForm, email: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Password</Form.Label>
                <Form.Control
                  type="password"
                  value={mgrForm.password}
                  onChange={(e) => setMgrForm({ ...mgrForm, password: e.target.value })}
                  required
                  minLength={6}
                />
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" type="button" onClick={() => setShowMgr(false)}>
                Cancel
              </Button>
              <Button type="submit" className="btn-eb-primary">
                Save
              </Button>
            </Modal.Footer>
          </Form>
        </Modal>

        <Modal show={showRes} onHide={() => setShowRes(false)} centered dialogClassName="eb-modal-shell" backdropClassName="eb-modal-backdrop" contentClassName="eb-modal-panel eb-card text-light">
          <Modal.Header closeButton closeVariant="white">
            <Modal.Title>Add resident</Modal.Title>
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
              <Form.Group className="mb-2">
                <Form.Label>Room (optional)</Form.Label>
                <Form.Select
                  value={resForm.roomId}
                  onChange={(e) => setResForm({ ...resForm, roomId: e.target.value })}
                >
                  <option value="">—</option>
                  {rooms.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.code}
                    </option>
                  ))}
                </Form.Select>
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

        <Modal show={showRoom} onHide={() => setShowRoom(false)} centered dialogClassName="eb-modal-shell" backdropClassName="eb-modal-backdrop" contentClassName="eb-modal-panel eb-card text-light">
          <Modal.Header closeButton closeVariant="white">
            <Modal.Title>Add room</Modal.Title>
          </Modal.Header>
          <Form onSubmit={addRoom}>
            <Modal.Body>
              <Form.Group className="mb-2">
                <Form.Label>Code</Form.Label>
                <Form.Control
                  value={roomForm.code}
                  onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  value={roomForm.name}
                  onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Floor</Form.Label>
                <Form.Control
                  value={roomForm.floor}
                  onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Capacity</Form.Label>
                <Form.Control
                  type="number"
                  min={1}
                  value={roomForm.capacity}
                  onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Default monthly EB (₹)</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={roomForm.monthlyEbAmount}
                  onChange={(e) => setRoomForm({ ...roomForm, monthlyEbAmount: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Default monthly units (kWh)</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  value={roomForm.defaultMonthlyUnits}
                  onChange={(e) => setRoomForm({ ...roomForm, defaultMonthlyUnits: e.target.value })}
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Tiered tariff slabs</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={4}
                  value={roomForm.tariffSlabsText}
                  onChange={(e) => setRoomForm({ ...roomForm, tariffSlabsText: e.target.value })}
                />
                <div className="small text-muted-custom mt-1">Format: each line as uptoUnits:rate. Use inf:rate for last slab.</div>
              </Form.Group>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" type="button" onClick={() => setShowRoom(false)}>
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
            <Modal.Title>Calculate EB bill</Modal.Title>
          </Modal.Header>
          <Form onSubmit={calcBill}>
            <Modal.Body>
              <Form.Group className="mb-2">
                <Form.Label>Room</Form.Label>
                <Form.Select
                  value={billForm.roomId}
                  onChange={(e) => setBillForm({ ...billForm, roomId: e.target.value })}
                  required
                >
                  <option value="">Select</option>
                  {rooms.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.code} (default ₹{r.monthlyEbAmount})
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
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
                <Form.Label>Total amount (₹) — optional if room default set</Form.Label>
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
                <Form.Label>Total units (kWh) — used for tiered tariff if amount is empty</Form.Label>
                <Form.Control
                  type="number"
                  min={0}
                  step="0.01"
                  value={billForm.totalUnits}
                  onChange={(e) => setBillForm({ ...billForm, totalUnits: e.target.value })}
                />
              </Form.Group>
              <p className="small text-muted-custom mb-0">
                Share = your present-days ÷ sum of everyone&apos;s present-days × room total. Unmarked days count as
                absent once any attendance exists for the room in that period.
              </p>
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
