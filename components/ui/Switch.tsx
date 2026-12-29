import React from 'react';

interface SwitchProps {
  text: string;
  label: string;
  isOn: boolean;
  onToggle: () => void;
}

const Switch: React.FC<SwitchProps> = ({ text, label, isOn, onToggle }) => (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: '12px',
  }}>
    <div style={{
      fontSize: '0.8rem',
      fontWeight: 600,
      color: 'var(--sidebar-text-secondary)',
    }}>
      {text}
    </div>
    <button
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      onClick={onToggle}
      style={{
        position: 'relative',
        width: '48px',
        height: '26px',
        flexShrink: 0,
        borderRadius: '999px',
        border: '1px solid var(--sidebar-border-color)',
        backgroundColor: isOn ? 'var(--primary-action-emerald)' : 'var(--sidebar-border-color)',
        cursor: 'pointer',
        padding: 0,
        transition: 'background-color 0.2s ease',
      }}
    >
      <span style={{
        position: 'absolute',
        top: '2px',
        left: '2px',
        width: '22px',
        height: '22px',
        borderRadius: '50%',
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)',
        transform: isOn ? 'translateX(22px)' : 'translateX(0)',
        transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      }} />
    </button>
  </div>
);

export default Switch;
