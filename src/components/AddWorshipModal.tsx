import React, { useState, useEffect } from 'react';
import './AddWorshipModal.css';

interface AddWorshipModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (name: string, time: string) => void;
  selectedDate: Date | null;
}

const AddWorshipModal: React.FC<AddWorshipModalProps> = ({ isOpen, onClose, onSave, selectedDate }) => {
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState<{ name?: string; time?: string }>({});

  useEffect(() => {
    if (isOpen) {
      setName('');
      setTime('');
      setError({});
    }
  }, [isOpen]);


  if (!isOpen) return null;

  const times = [];
  for (let hour = 8; hour <= 22; hour++) {
    const hourString = hour.toString().padStart(2, '0');
    times.push(`${hourString}:00`);
    if (hour < 22) {
      times.push(`${hourString}:30`);
    }
  }

  const handleSave = () => {
    let newErrors: { name?: string; time?: string } = {};
    if (!name.trim()) newErrors.name = 'Name is required';
    if (!time) newErrors.time = 'Time is required';

    if (Object.keys(newErrors).length > 0) {
      setError(newErrors);
      return;
    }
    
    setError({});
    onSave(name, time);
    setName('');
    setTime('');
    onClose();
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2>Add worship on {selectedDate?.toDateString()}</h2>
        <div className="field-wrapper">
          <div className="form-group">
            <label htmlFor="worship-name">Name:</label>
            <input
              id="worship-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(prev => ({ ...prev, name: '' }));
              }}
              placeholder="Enter worship name"
            />
          </div>
          {error.name && <span className="error-message">{error.name}</span>}
        </div>
        <div className="field-wrapper">
          <div className="form-group">
            <label htmlFor="worship-time">Time:</label>
            <select
              id="worship-time"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setError(prev => ({ ...prev, time: '' }));
              }}
            >
              <option value="">Select time</option>
              {times.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          {error.time && <span className="error-message">{error.time}</span>}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  );
};

export default AddWorshipModal;
