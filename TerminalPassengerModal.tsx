import React, { useState } from 'react';
import { DoorOpen, Ticket, UserCheck, UserMinus, X } from 'lucide-react';
import { ActiveTripState, BusModel } from '../types/game';

interface TerminalPassengerModalProps {
  trip: ActiveTripState;
  bus: BusModel;
  doorOpen: boolean;
  nearbyStopName: string | null;
  onToggleDoor: () => void;
  onBoardPassengers: (count: number, ticketPrice: number) => void;
  onDropPassengers: (count: number) => void;
  onClose: () => void;
}

export const TerminalPassengerModal: React.FC<TerminalPassengerModalProps> = ({
  trip,
  bus,
  doorOpen,
  nearbyStopName,
  onToggleDoor,
  onBoardPassengers,
  onDropPassengers,
  onClose,
}) => {
  const [waitingQueue, setWaitingQueue] = useState(() => Math.min(bus.seats, 18 + Math.floor(Math.random() * 20)));
  const [farePrice, setFarePrice] = useState(trip.ticketPrice);

  const seatsFree = Math.max(0, bus.seats - trip.passengersOnboard);
  const canBoard = doorOpen && seatsFree > 0 && waitingQueue > 0;

  const handleSellBatch = (qty: number) => {
    const actual = Math.min(qty, seatsFree, waitingQueue);
    if (actual <= 0) return;
    setWaitingQueue((w) => w - actual);
    onBoardPassengers(actual, farePrice);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              {nearbyStopName ?? trip.fromDistrict.terminalName}
            </h2>
            <p className="text-xs text-slate-400">
              Ticket Counter &amp; Passenger Boarding · {trip.fromDistrict.name} → {trip.toDistrict.name}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Status Metrics */}
          <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Onboard Seats</div>
              <div className="font-display text-xl font-bold text-white mt-0.5">
                {trip.passengersOnboard}/{bus.seats}
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Platform Queue</div>
              <div className="font-display text-xl font-bold text-amber-400 mt-0.5">
                {waitingQueue} waiting
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Fares Collected</div>
              <div className="font-display text-xl font-bold text-emerald-400 mt-0.5">
                ৳{trip.fareEarned.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Door Control Warning */}
          <div className="bg-[#0b1015] border border-slate-800 rounded-lg p-3.5 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-white">
                Passenger Door Status:{' '}
                <span className={doorOpen ? 'text-emerald-400' : 'text-rose-400'}>
                  {doorOpen ? 'OPEN (Ready for Boarding)' : 'CLOSED'}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                Open the kerbside door before issuing tickets or dropping passengers.
              </div>
            </div>
            <button
              onClick={onToggleDoor}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                doorOpen
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <DoorOpen className="w-4 h-4" />
              {doorOpen ? 'Close Door' : 'Open Door'}
            </button>
          </div>

          {/* Ticket Fare Adjuster */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-amber-400" />
                Ticket Fare ({bus.companyName} · {bus.isAC ? 'AC' : 'Non-AC'})
              </span>
              <span className="font-display text-base font-bold text-emerald-400 tabular-nums">
                ৳{farePrice} / seat
              </span>
            </div>
            <input
              type="range"
              min={Math.round(trip.ticketPrice * 0.7)}
              max={Math.round(trip.ticketPrice * 1.4)}
              step={10}
              value={farePrice}
              onChange={(e) => setFarePrice(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Discounted (High Demand)</span>
              <span>Standard BRTA Rate: ৳{trip.ticketPrice}</span>
              <span>Premium</span>
            </div>
          </div>

          {/* Ticket Issuing & Drop-off Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-2">
              <button
                disabled={!canBoard}
                onClick={() => handleSellBatch(1)}
                className="px-3 py-2 rounded-md bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" /> Sell 1 Ticket
              </button>
              <button
                disabled={!canBoard}
                onClick={() => handleSellBatch(10)}
                className="px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
              >
                Sell 10 Tickets
              </button>
              <button
                disabled={!canBoard}
                onClick={() => handleSellBatch(seatsFree)}
                className="px-3 py-2 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
              >
                Fill Available ({Math.min(seatsFree, waitingQueue)})
              </button>
            </div>

            {trip.passengersOnboard > 0 && trip.progress01 > 0.15 && (
              <button
                disabled={!doorOpen}
                onClick={() => onDropPassengers(Math.min(trip.passengersOnboard, 8))}
                className="px-3 py-2 rounded-md bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <UserMinus className="w-3.5 h-3.5" /> Drop Off (8)
              </button>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-[#0b1015] border-t border-slate-800 flex justify-end">
          <button
            onClick={() => {
              if (doorOpen) onToggleDoor();
              onClose();
            }}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
          >
            Close Doors &amp; Depart Terminal
          </button>
        </div>
      </div>
    </div>
  );
};
