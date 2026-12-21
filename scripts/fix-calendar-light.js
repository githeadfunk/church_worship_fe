import fs from 'fs';
const path = 'e:\\projects\\church_worship_fe\\src\\styles\\index.css';
let css = fs.readFileSync(path, 'utf8');

const oldBlock = `  .calendar-container {
    margin-bottom: 0.75rem !important;
    color: #e0e0e0 !important;
  }

  .calendar-header h2 {
    font-size: 1.15rem !important;
    margin: 0 !important;
  }

  .calendar-header p {
    font-size: 0.85rem !important;
  }

  .react-calendar {
    font-size: 14px !important;
    width: 100% !important;
  }

  .react-calendar__navigation {
    margin-bottom: 0.75rem !important;
  }

  .react-calendar__navigation button {
    height: 3.2rem !important;
    min-width: 48px !important;
    font-size: 1.1rem !important;
    font-weight: 600 !important;
  }

  .react-calendar__month-view__weekdays__weekday {
    font-size: 0.7rem !important;
    padding: 0.4em !important;
  }

  .react-calendar__month-view__days__day,
  .react-calendar__month-view__weekdays__weekday,
  .react-calendar__month-view__weekdays__weekday abbr {
    color: #e0e0e0 !important;
    text-decoration: none !important;
  }

  .react-calendar__month-view__days__day--weekend,
  .react-calendar__month-view__weekdays__weekday--weekend,
  .react-calendar__month-view__weekdays__weekday--weekend abbr {
    color: #ff8a8a !important;
  }

  .react-calendar__month-view__days__day {
    min-height: 64px !important;
    height: auto !important;
    padding: 6px 4px !important;
    font-size: 13px !important;
    flex-basis: 14.2857% !important;
    max-width: 14.2857% !important;
    box-sizing: border-box !important;
  }

  .react-calendar__month-view__weekdays__weekday {
    flex-basis: 14.2857% !important;
    max-width: 14.2857% !important;
    box-sizing: border-box !important;
  }`;

const newBlock = `  /* Mobile Light Theme - Calendar */
  .calendar-section {
    background-color: #ffffff !important;
    border: none !important;
  }

  .calendar-container {
    margin-bottom: 0.75rem !important;
    color: #213547 !important;
  }

  .calendar-header h2 {
    font-size: 1.15rem !important;
    margin: 0 !important;
    color: #213547 !important;
  }

  .calendar-header p {
    font-size: 0.85rem !important;
    color: #666 !important;
  }

  .react-calendar {
    font-size: 14px !important;
    width: 100% !important;
    background-color: #ffffff !important;
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    color: #213547 !important;
  }

  .react-calendar__navigation {
    margin-bottom: 0.75rem !important;
  }

  .react-calendar__navigation button {
    height: 3.2rem !important;
    min-width: 48px !important;
    font-size: 1.1rem !important;
    font-weight: 600 !important;
    color: #213547 !important;
    background-color: #f5f5f5 !important;
  }

  .react-calendar__month-view__weekdays__weekday {
    font-size: 0.7rem !important;
    padding: 0.4em !important;
    color: #213547 !important;
    flex-basis: 14.2857% !important;
    max-width: 14.2857% !important;
    box-sizing: border-box !important;
    text-transform: uppercase;
  }

  .react-calendar__month-view__days__day,
  .react-calendar__month-view__weekdays__weekday,
  .react-calendar__month-view__weekdays__weekday abbr {
    color: #213547 !important;
    text-decoration: none !important;
  }

  .react-calendar__month-view__days__day--weekend,
  .react-calendar__month-view__weekdays__weekday--weekend,
  .react-calendar__month-view__weekdays__weekday--weekend abbr {
    color: #d32f2f !important;
  }

  .react-calendar__month-view__days__day {
    min-height: 64px !important;
    height: auto !important;
    padding: 6px 4px !important;
    font-size: 13px !important;
    flex-basis: 14.2857% !important;
    max-width: 14.2857% !important;
    box-sizing: border-box !important;
    border: none !important;
  }

  .react-calendar__tile--now {
    background-color: #e8f5ff !important;
  }

  .react-calendar__tile--active {
    background-color: #646cff !important;
    color: #ffffff !important;
  }

  .react-calendar__navigation button:disabled {
    color: #999 !important;
    background-color: #f0f0f0 !important;
  }

  .react-calendar__navigation button:enabled:hover {
    background-color: #e6e6e6 !important;
  }`;

if (!css.includes(oldBlock)) {
  console.log('OLD BLOCK NOT FOUND');
  process.exit(1);
}

css = css.replace(oldBlock, newBlock);
fs.writeFileSync(path, css);
console.log('Calendar block replaced successfully');