import { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Table, Button, Alert, Badge } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import AppNavbar from '../components/AppNavbar';
import api from '../api';

export default function ResidentDashboard() {
  const [data, setData] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [bills, setBills] = useState([]);
  const [err, setErr] = useState('');

  const load = async () => {
    setErr('');
    try {
      const [d, a, b] = await Promise.all([
        api.get('/resident/dashboard'),
        api.get('/resident/attendance'),
        api.get('/resident/bills'),
      ]);
      setData(d.data);
      setAttendance(a.data);
      setBills(b.data);
    } catch (e) {
      setErr(e.response?.data?.message || 'Failed to load');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const downloadPdfAuth = async (billId) => {
    try {
      const token = localStorage.getItem('smart_eb_auth');
      const res = await fetch(`/api/resident/bills/${billId}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eb-bill-${billId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErr('Could not download PDF.');
    }
  };

  return (
    <>
      <AppNavbar title="Resident dashboard" />
      <Container className="pb-5">
        {err && (
          <Alert variant="danger" dismissible onClose={() => setErr('')}>
            {err}
          </Alert>
        )}

        <Row className="g-4 mb-4">
          <Col md={6}>
            <Card className="eb-card text-light h-100">
              <Card.Body>
                <h5 className="mb-2">Your room</h5>
                {data?.room ? (
                  <>
                    <div className="fs-4 fw-bold">{data.room.code}</div>
                    <div className="text-muted-custom">{data.room.name || '—'}</div>
                  </>
                ) : (
                  <p className="text-muted-custom mb-0">You are not assigned to a room yet. Contact admin.</p>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col md={6}>
            <Card className="eb-card text-light h-100">
              <Card.Body className="d-flex flex-column">
                <h5 className="mb-2">Payments</h5>
                <p className="text-muted-custom small flex-grow-1">
                  Pay your share with demo checkout or Stripe (if configured).
                </p>
                <Button as={Link} to="/resident/payments" className="btn-eb-primary align-self-start">
                  Go to payments
                </Button>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <Card className="eb-card text-light mb-4">
          <Card.Body>
            <h5 className="mb-3">Attendance (recent)</h5>
            <Table striped bordered hover variant="eb-table" size="sm" responsive>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {attendance.length === 0 && (
                  <tr>
                    <td colSpan={2} className="text-muted-custom">
                      No attendance records yet.
                    </td>
                  </tr>
                )}
                {attendance.map((r) => (
                  <tr key={r._id}>
                    <td>{r.date}</td>
                    <td>{r.present ? <Badge bg="success">Present</Badge> : <Badge bg="secondary">Absent</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>

        <Card className="eb-card text-light">
          <Card.Body>
            <h5 className="mb-3">Your bills</h5>
            <Table striped bordered hover variant="eb-table" size="sm" responsive>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Your share</th>
                  <th>Present days</th>
                  <th>PDF</th>
                </tr>
              </thead>
              <tbody>
                {bills.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-muted-custom">
                      No bills yet.
                    </td>
                  </tr>
                )}
                {bills.map((b) => (
                  <tr key={b._id}>
                    <td>
                      {b.periodStart} → {b.periodEnd}
                    </td>
                    <td>₹{b.myShare?.toFixed?.(2) ?? b.myShare}</td>
                    <td>{b.myDays}</td>
                    <td>
                      <Button size="sm" className="btn-eb-secondary" onClick={() => downloadPdfAuth(b._id)}>
                        Download
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      </Container>
    </>
  );
}
