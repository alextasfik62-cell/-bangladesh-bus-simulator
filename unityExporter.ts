export interface UnityScriptFile {
  path: string;
  title: string;
  code: string;
}

export const UNITY_CSHARP_PROJECT_FILES: UnityScriptFile[] = [
  {
    path: 'Assets/Scripts/Vehicles/BusVehicleConfigSO.cs',
    title: 'Bus Vehicle ScriptableObject Config',
    code: `using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    [CreateAssetMenu(menuName = "BusSimulator/Vehicle Config", fileName = "BusVehicleConfig")]
    public class BusVehicleConfigSO : ScriptableObject
    {
        public string busId = "shd_jetliner_3plus";
        public string displayName = "Jetliner SHD 3+ Coach";
        public float massKg = 17500f;
        public float maxEngineTorqueNm = 2250f;
        public float maxBrakeTorqueNm = 5200f;
        public float maxSteerAngleDeg = 36f;
        public float maxSpeedKmh = 128f;
        public float[] forwardGearRatios = { 3.85f, 2.32f, 1.54f, 1.10f, 0.82f };
        public int seatCapacity = 42;
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/BusController.cs',
    title: 'Master Heavy Bus Controller',
    code: `using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    [RequireComponent(typeof(Rigidbody))]
    [RequireComponent(typeof(BusEngine))]
    [RequireComponent(typeof(AutomaticGearbox))]
    [RequireComponent(typeof(BusWheelPhysics))]
    [RequireComponent(typeof(BusSuspension))]
    public class BusController : MonoBehaviour
    {
        public BusVehicleConfigSO config;
        public float steerSpeedFactor = 7.5f;
        public float airPressureBar { get; private set; } = 8.6f;
        public float fuelLiters { get; private set; } = 260f;
        public float speedKmh { get; private set; }
        public bool handbrakeActive;
        public bool doorsOpen;

        private Rigidbody _rb;
        private BusEngine _engine;
        private AutomaticGearbox _gearbox;
        private BusWheelPhysics _wheels;
        private BusSuspension _suspension;
        private float _brakeApplied;
        private float _steerNormalized;

        private void Awake()
        {
            _rb = GetComponent<Rigidbody>();
            _engine = GetComponent<BusEngine>();
            _gearbox = GetComponent<AutomaticGearbox>();
            _wheels = GetComponent<BusWheelPhysics>();
            _suspension = GetComponent<BusSuspension>();
            if (config != null) _rb.mass = config.massKg;
            _rb.centerOfMass = new Vector3(0f, -0.72f, 0.15f);
        }

        public void ApplyDriveInput(float throttle, float brake, float steerInput, bool automatic = true)
        {
            speedKmh = _rb.linearVelocity.magnitude * 3.6f;
            _steerNormalized = Mathf.Lerp(_steerNormalized, steerInput, Time.fixedDeltaTime * steerSpeedFactor);

            if (automatic) _gearbox.EvaluateAutoShift(speedKmh, throttle);
            float gearRatio = _gearbox.GetActiveRatio();

            float engineTorque = _engine.StepEngine(throttle, speedKmh, gearRatio, _gearbox.IsShifting, doorsOpen || handbrakeActive, Time.fixedDeltaTime);
            _wheels.ApplyDriveTorque(engineTorque);
            _wheels.ApplySteering(_steerNormalized, config != null ? config.maxSteerAngleDeg : 36f, speedKmh);

            // Progressive pneumatic braking
            _brakeApplied = Mathf.MoveTowards(_brakeApplied, brake > 0.05f ? brake : 0f, Time.fixedDeltaTime * 4.2f);
            float maxBrake = config != null ? config.maxBrakeTorqueNm : 5200f;
            float airEfficiency = Mathf.Clamp01(airPressureBar / 5.5f);
            float appliedBrake = handbrakeActive ? maxBrake * 1.4f : _brakeApplied * maxBrake * airEfficiency;
            _wheels.ApplyBrakeTorque(appliedBrake);

            if (_brakeApplied > 0.05f) airPressureBar = Mathf.Max(3.2f, airPressureBar - Time.fixedDeltaTime * 0.28f * _brakeApplied);
            else airPressureBar = Mathf.Min(9.0f, airPressureBar + Time.fixedDeltaTime * 0.55f);

            fuelLiters = Mathf.Max(0f, fuelLiters - throttle * 0.0045f * Time.fixedDeltaTime);
            _suspension.ApplyBodyRollAndPitch(_rb, _steerNormalized, speedKmh, _brakeApplied, Time.fixedDeltaTime);
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/BusEngine.cs',
    title: 'Diesel Engine Torque Curve & Compression Braking',
    code: `using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    public class BusEngine : MonoBehaviour
    {
        public float idleRpm = 720f;
        public float maxRpm = 2650f;
        public float peakTorqueNm = 2680f;
        public float currentRpm { get; private set; } = 740f;
        public bool engineRunning = true;
        public bool isEngineBraking { get; private set; }

        public float StepEngine(float throttle, float speedKmh, float gearRatio, bool isShifting, bool locked, float dt)
        {
            if (!engineRunning) { currentRpm = Mathf.Lerp(currentRpm, 0f, dt * 6f); isEngineBraking = false; return 0f; }

            float speedMs = speedKmh / 3.6f;
            float shiftDip = isShifting ? 0.85f : 1.0f;
            float wheelRpm = Mathf.Abs(gearRatio) < 0.01f
                ? idleRpm + throttle * 1650f
                : (idleRpm + speedMs * Mathf.Abs(gearRatio) * 52f + throttle * 320f) * shiftDip;
            currentRpm = Mathf.Lerp(currentRpm, Mathf.Clamp(wheelRpm, idleRpm, maxRpm), dt * 9.5f);

            if (locked || Mathf.Abs(gearRatio) < 0.01f) { isEngineBraking = false; return 0f; }

            float rpmNorm = Mathf.Clamp01((currentRpm - idleRpm) / 1820f);
            float torqueCurve = 0.64f + 0.56f * Mathf.Sin(rpmNorm * Mathf.PI);
            if (throttle < 0.05f && speedMs > 1.0f && gearRatio > 0f)
            {
                isEngineBraking = true;
                return -(180f + gearRatio * 140f);
            }

            isEngineBraking = false;
            float shiftScale = isShifting ? 0.22f : 1.0f;
            return throttle * peakTorqueNm * gearRatio * torqueCurve * shiftScale;
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/AutomaticGearbox.cs',
    title: '5-Speed Automatic Gearbox with Hysteresis',
    code: `using System;
using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    public class AutomaticGearbox : MonoBehaviour
    {
        public float[] gearRatios = { 3.85f, 2.32f, 1.54f, 1.10f, 0.82f };
        public float reverseRatio = -3.6f;
        public int currentGear = 1; // -1=R, 0=N, 1..N
        public float shiftDurationSec = 0.24f;
        public bool IsShifting => _shiftTimer > 0f;

        public event Action<int> OnGearChanged;

        // 0-15 (G1), 15-30 (G2), 30-50 (G3), 50-75 (G4), 75+ (G5)
        private static readonly float[] UpshiftKmh = { 15f, 30f, 50f, 75f, 94f };
        private static readonly float[] DownshiftKmh = { 11f, 24f, 43f, 66f, 85f };
        private float _shiftTimer;

        private void Update()
        {
            if (_shiftTimer > 0f) _shiftTimer = Mathf.Max(0f, _shiftTimer - Time.deltaTime);
        }

        public void EvaluateAutoShift(float speedKmh, float throttle)
        {
            if (_shiftTimer > 0f) return;
            if (currentGear == 0 && throttle > 0.05f) { ShiftTo(1); return; }
            if (currentGear <= 0) return;

            int maxGear = gearRatios.Length;
            float up = currentGear - 1 < UpshiftKmh.Length ? UpshiftKmh[currentGear - 1] : 999f;
            float down = currentGear > 1 && currentGear - 2 < DownshiftKmh.Length ? DownshiftKmh[currentGear - 2] : -1f;

            if (speedKmh >= up && currentGear < maxGear && throttle > 0.08f) ShiftTo(currentGear + 1);
            else if (speedKmh < down && currentGear > 1) ShiftTo(currentGear - 1);
        }

        public void ShiftTo(int nextGear)
        {
            if (nextGear == currentGear) return;
            currentGear = Mathf.Clamp(nextGear, -1, gearRatios.Length);
            _shiftTimer = shiftDurationSec;
            OnGearChanged?.Invoke(currentGear);
        }

        public float GetActiveRatio()
        {
            if (currentGear == -1) return reverseRatio;
            if (currentGear == 0) return 0f;
            return gearRatios[Mathf.Clamp(currentGear - 1, 0, gearRatios.Length - 1)];
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/BusWheelPhysics.cs',
    title: 'WheelCollider Drive, Steer & Visual Mesh Sync',
    code: `using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    public class BusWheelPhysics : MonoBehaviour
    {
        public WheelCollider frontLeftCollider;
        public WheelCollider frontRightCollider;
        public WheelCollider rearLeftCollider;
        public WheelCollider rearRightCollider;

        public Transform frontLeftMesh;
        public Transform frontRightMesh;
        public Transform rearLeftMesh;
        public Transform rearRightMesh;

        public void ApplyDriveTorque(float motorTorque)
        {
            rearLeftCollider.motorTorque = motorTorque;
            rearRightCollider.motorTorque = motorTorque;
        }

        public void ApplySteering(float steerNorm, float maxAngleDeg, float speedKmh)
        {
            float speedScale = Mathf.Clamp(1f - speedKmh / 145f, 0.35f, 1f);
            float angle = steerNorm * maxAngleDeg * speedScale;
            frontLeftCollider.steerAngle = angle;
            frontRightCollider.steerAngle = angle;
        }

        public void ApplyBrakeTorque(float brakeTorque)
        {
            frontLeftCollider.brakeTorque = brakeTorque * 0.65f;
            frontRightCollider.brakeTorque = brakeTorque * 0.65f;
            rearLeftCollider.brakeTorque = brakeTorque;
            rearRightCollider.brakeTorque = brakeTorque;
        }

        private void LateUpdate()
        {
            SyncWheel(frontLeftCollider, frontLeftMesh);
            SyncWheel(frontRightCollider, frontRightMesh);
            SyncWheel(rearLeftCollider, rearLeftMesh);
            SyncWheel(rearRightCollider, rearRightMesh);
        }

        private static void SyncWheel(WheelCollider col, Transform mesh)
        {
            if (col == null || mesh == null) return;
            col.GetWorldPose(out var pos, out var rot);
            mesh.SetPositionAndRotation(pos, rot);
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/BusSuspension.cs',
    title: 'Air-Ride Suspension Roll, Pitch & Heave',
    code: `using UnityEngine;

namespace BangladeshBusSim.Vehicles
{
    public class BusSuspension : MonoBehaviour
    {
        public Transform chassisBody;
        public float maxRollDeg = 3.2f;
        public float maxPitchDeg = 2.4f;
        private float _roll;
        private float _pitch;

        public void ApplyBodyRollAndPitch(Rigidbody rb, float steerNorm, float speedKmh, float brakeApplied, float dt)
        {
            if (chassisBody == null) return;
            float targetRoll = Mathf.Clamp(steerNorm * (speedKmh / 75f) * maxRollDeg, -maxRollDeg, maxRollDeg);
            float targetPitch = Mathf.Clamp(brakeApplied * maxPitchDeg, -maxPitchDeg, maxPitchDeg);
            _roll = Mathf.Lerp(_roll, targetRoll, dt * 8f);
            _pitch = Mathf.Lerp(_pitch, targetPitch, dt * 8f);
            chassisBody.localRotation = Quaternion.Euler(_pitch, 0f, -_roll);
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Audio/BusAudioManager.cs',
    title: 'Multi-Layer Diesel Engine, Turbo & Tire Audio Manager',
    code: `using UnityEngine;
using UnityEngine.Audio;

namespace BangladeshBusSim.Audio
{
    public class BusAudioManager : MonoBehaviour
    {
        public AudioMixerGroup engineMixerGroup;
        public AudioSource engineIdleSource;
        public AudioSource engineMidSource;
        public AudioSource engineHighSource;
        public AudioSource turboWhistleSource;
        public AudioSource tireRollSource;
        public AudioSource sfxSource;

        public AudioClip engineStartClip;
        public AudioClip engineShutdownClip;
        public AudioClip gearShiftClip;
        public AudioClip hornClip;
        public AudioClip doorPneumaticClip;

        public void PlayEngineStart() { if (sfxSource && engineStartClip) sfxSource.PlayOneShot(engineStartClip); }
        public void PlayEngineShutdown() { if (sfxSource && engineShutdownClip) sfxSource.PlayOneShot(engineShutdownClip); }
        public void PlayGearShift() { if (sfxSource && gearShiftClip) sfxSource.PlayOneShot(gearShiftClip); }
        public void PlayDoorSound() { if (sfxSource && doorPneumaticClip) sfxSource.PlayOneShot(doorPneumaticClip); }

        public void UpdateEngineAudio(float rpm, float throttle, float speedKmh)
        {
            float norm = Mathf.Clamp01((rpm - 680f) / 1950f);
            if (engineIdleSource) { engineIdleSource.volume = Mathf.Lerp(0.75f, 0.25f, norm); engineIdleSource.pitch = 0.88f + norm * 0.45f; }
            if (engineMidSource) { engineMidSource.volume = Mathf.Lerp(0.15f, 0.82f, norm) * (0.6f + 0.4f * throttle); engineMidSource.pitch = 0.72f + norm * 0.75f; }
            if (engineHighSource) { engineHighSource.volume = Mathf.Clamp01((norm - 0.35f) * 1.4f) * (0.5f + 0.5f * throttle); engineHighSource.pitch = 0.78f + norm * 0.85f; }
            if (turboWhistleSource) { turboWhistleSource.volume = rpm > 1550f ? Mathf.Clamp01((rpm - 1550f) / 1100f) * 0.35f * Mathf.Max(0.2f, throttle) : 0f; turboWhistleSource.pitch = 0.85f + norm * 0.65f; }
            if (tireRollSource) { float spd = Mathf.Clamp01(speedKmh / 95f); tireRollSource.volume = speedKmh > 3f ? Mathf.Pow(spd, 1.3f) * 0.65f : 0f; tireRollSource.pitch = 0.75f + spd * 0.5f; }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Audio/BusBrakeAudio.cs',
    title: 'Pneumatic Brake Hiss & Air Release Audio',
    code: `using UnityEngine;

namespace BangladeshBusSim.Audio
{
    public class BusBrakeAudio : MonoBehaviour
    {
        public AudioSource continuousHissSource;
        public AudioSource airReleaseSource;
        public AudioClip heavyAirReleaseClip;
        private float _prevBrake;

        public void UpdateBrakeAudio(float brakeInput, float speedKmh)
        {
            if (continuousHissSource != null)
                continuousHissSource.volume = (brakeInput > 0.08f && speedKmh > 1.5f) ? brakeInput * 0.42f : 0f;

            if (_prevBrake > 0.4f && brakeInput <= 0.05f && airReleaseSource != null && heavyAirReleaseClip != null)
                airReleaseSource.PlayOneShot(heavyAirReleaseClip, 0.85f);

            _prevBrake = brakeInput;
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Passengers/PassengerSeat.cs',
    title: 'Individual Bus Seat Anchor',
    code: `using UnityEngine;

namespace BangladeshBusSim.Passengers
{
    public class PassengerSeat : MonoBehaviour
    {
        public int seatIndex;
        public bool isWindowSeat;
        public bool isUpperDeck;
        public bool isOccupied { get; private set; }

        public void SetOccupied(bool occupied) => isOccupied = occupied;
    }
}`,
  },
  {
    path: 'Assets/Scripts/Passengers/PassengerAnimationController.cs',
    title: 'Seated Passenger Breathing, Glances & Sway',
    code: `using UnityEngine;

namespace BangladeshBusSim.Passengers
{
    public class PassengerAnimationController : MonoBehaviour
    {
        public Transform torsoTransform;
        public Transform headTransform;
        private float _phase;

        private void Awake() => _phase = Random.Range(0f, Mathf.PI * 2f);

        public void TickMotion(float timeSec, float busRollRad, float busPitchRad)
        {
            if (torsoTransform != null)
            {
                float breath = Mathf.Sin(timeSec * 2.1f + _phase) * 0.8f;
                torsoTransform.localRotation = Quaternion.Euler(-6f - busPitchRad * Mathf.Rad2Deg * 1.1f + breath, 0f, -busRollRad * Mathf.Rad2Deg * 1.4f);
            }
            if (headTransform != null)
            {
                float glance = Mathf.Sin(timeSec * 0.55f + _phase * 2.1f) * 8f;
                headTransform.localRotation = Quaternion.Euler(0f, glance, 0f);
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Passengers/PassengerManager.cs',
    title: '3D Seated Passenger Occupancy & Boarding Manager',
    code: `using System;
using System.Collections.Generic;
using UnityEngine;

namespace BangladeshBusSim.Passengers
{
    public class PassengerManager : MonoBehaviour
    {
        public List<PassengerSeat> seats = new();
        public GameObject[] passengerPrefabs;
        public int passengersOnboard { get; private set; }
        public int totalFareBdt { get; private set; }
        public bool doorsOpen { get; private set; }

        public event Action<int, int> OnPassengersChanged;
        private readonly List<GameObject> _spawnedPassengers = new();

        public void SetDoors(bool open) => doorsOpen = open;

        public int SellTicketsAndBoard(int waitingCount, int farePerSeat)
        {
            if (!doorsOpen) return 0;
            int boardable = Mathf.Min(waitingCount, seats.Count - passengersOnboard);
            for (int i = 0; i < boardable; i++)
            {
                var seat = seats[passengersOnboard];
                seat.SetOccupied(true);
                if (passengerPrefabs.Length > 0)
                {
                    var prefab = passengerPrefabs[(passengersOnboard + i) % passengerPrefabs.Length];
                    var pax = Instantiate(prefab, seat.transform.position, seat.transform.rotation, seat.transform);
                    _spawnedPassengers.Add(pax);
                }
                passengersOnboard++;
            }
            totalFareBdt += boardable * farePerSeat;
            OnPassengersChanged?.Invoke(passengersOnboard, totalFareBdt);
            return boardable;
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/UI/BusDashboardUI.cs',
    title: '3D Cockpit Speedometer/RPM Needles & Digital HUD',
    code: `using UnityEngine;
using UnityEngine.UI;
using BangladeshBusSim.Vehicles;

namespace BangladeshBusSim.UI
{
    public class BusDashboardUI : MonoBehaviour
    {
        public BusController bus;
        public BusEngine engine;
        public AutomaticGearbox gearbox;
        public Transform speedNeedlePivot;
        public Transform rpmNeedlePivot;
        public Text speedText;
        public Text gearText;

        private void Update()
        {
            if (bus == null || engine == null || gearbox == null) return;
            float spdFrac = Mathf.Clamp01(bus.speedKmh / 140f);
            float rpmFrac = Mathf.Clamp01(engine.currentRpm / 3000f);

            if (speedNeedlePivot) speedNeedlePivot.localRotation = Quaternion.Euler(0f, 0f, Mathf.Lerp(130f, -130f, spdFrac));
            if (rpmNeedlePivot) rpmNeedlePivot.localRotation = Quaternion.Euler(0f, 0f, Mathf.Lerp(130f, -130f, rpmFrac));
            if (speedText) speedText.text = Mathf.RoundToInt(bus.speedKmh).ToString("00");
            if (gearText) gearText.text = gearbox.currentGear == -1 ? "R" : gearbox.currentGear == 0 ? "N" : $"D{gearbox.currentGear}";
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Camera/CameraController.cs',
    title: 'Multi-View Camera Rig & Road Micro-Vibration',
    code: `using UnityEngine;

namespace BangladeshBusSim.CameraRig
{
    public enum CameraViewMode { Chase, Cockpit, Hood, Cinematic }

    public class CameraController : MonoBehaviour
    {
        public Transform targetBus;
        public Transform cockpitAnchor;
        public Transform hoodAnchor;
        public GameObject driverVisualRoot;
        public CameraViewMode viewMode = CameraViewMode.Chase;

        public void CycleView() => viewMode = (CameraViewMode)(((int)viewMode + 1) % 4);

        public void UpdateCamera(float speedKmh, float dt)
        {
            if (targetBus == null) return;
            if (driverVisualRoot != null) driverVisualRoot.SetActive(viewMode != CameraViewMode.Cockpit);

            float speedNorm = Mathf.Clamp01(speedKmh / 120f);
            float vib = Mathf.Sin(Time.time * 24f) * speedNorm * 0.008f;

            if (viewMode == CameraViewMode.Cockpit && cockpitAnchor != null)
            {
                transform.position = cockpitAnchor.position + Vector3.up * vib;
                transform.rotation = cockpitAnchor.rotation;
            }
            else if (viewMode == CameraViewMode.Chase)
            {
                Vector3 desired = targetBus.position - targetBus.forward * (11.8f + speedNorm * 2.2f) + Vector3.up * (4.4f + vib);
                transform.position = Vector3.Lerp(transform.position, desired, dt * 7.5f);
                transform.LookAt(targetBus.position + targetBus.forward * 14f + Vector3.up * 1.9f);
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Core/GraphicsQualityManager.cs',
    title: 'URP Clear Daylight & Quality Preset Scaler',
    code: `using UnityEngine;

namespace BangladeshBusSim.Core
{
    public enum GraphicsPreset { Low, Medium, High, Ultra }

    public class GraphicsQualityManager : MonoBehaviour
    {
        public Light sunLight;

        public void ApplyPreset(GraphicsPreset preset)
        {
            QualitySettings.SetQualityLevel((int)preset, true);
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogDensity = 0.00055f; // Crisp daylight without white haze
            if (sunLight != null)
            {
                sunLight.intensity = 1.75f;
                sunLight.shadows = preset == GraphicsPreset.Low ? LightShadows.None : LightShadows.Soft;
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/World/DistrictChunkStreamer.cs',
    title: 'Route-Aware 64-District Road & Chunk Streamer',
    code: `using System.Collections.Generic;
using UnityEngine;

namespace BangladeshBusSim.World
{
    public enum RoadSegmentType { CityRoad, Expressway, Highway, Flyover, TollRoad, Bridge, VillageRoad, NarrowRoad }

    [System.Serializable]
    public struct RouteSegment
    {
        public int startChunk;
        public int endChunk;
        public RoadSegmentType roadType;
        public float targetHalfWidth;
        public float targetElevationY;
        public string locationName;
    }

    public class DistrictChunkStreamer : MonoBehaviour
    {
        public Transform playerBus;
        public float chunkLength = 100f;
        public int chunksAhead = 5;
        public int chunksBehind = 2;
        public List<RouteSegment> activeRouteSegments = new();
        public GameObject[] roadPrefabsByType;

        private readonly Dictionary<int, GameObject> _activeChunks = new();
        private string _activeRouteKey = "";

        public void LoadRoute(string routeKey, List<RouteSegment> segments)
        {
            if (_activeRouteKey == routeKey) return;
            _activeRouteKey = routeKey;
            activeRouteSegments = segments;
            foreach (var kv in _activeChunks) Destroy(kv.Value);
            _activeChunks.Clear();
        }

        private RouteSegment GetSegmentAtChunk(int idx)
        {
            foreach (var seg in activeRouteSegments)
                if (idx >= seg.startChunk && idx <= seg.endChunk) return seg;
            return activeRouteSegments.Count > 0 ? activeRouteSegments[0] : default;
        }

        private void Update()
        {
            if (playerBus == null || activeRouteSegments.Count == 0) return;
            int currentIdx = Mathf.FloorToInt(playerBus.position.z / chunkLength);

            for (int i = Mathf.Max(0, currentIdx - chunksBehind); i <= currentIdx + chunksAhead; i++)
            {
                if (!_activeChunks.ContainsKey(i))
                {
                    var seg = GetSegmentAtChunk(i);
                    var prefab = roadPrefabsByType[(int)seg.roadType % roadPrefabsByType.Length];
                    var chunk = Instantiate(prefab, new Vector3(0f, 0f, i * chunkLength), Quaternion.identity);
                    _activeChunks[i] = chunk;
                }
            }

            var toUnload = new List<int>();
            foreach (var kv in _activeChunks)
            {
                if (kv.Key < currentIdx - chunksBehind || kv.Key > currentIdx + chunksAhead)
                    toUnload.Add(kv.Key);
            }
            foreach (int idx in toUnload)
            {
                Destroy(_activeChunks[idx]);
                _activeChunks.Remove(idx);
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Save/OfflineSaveSystem.cs',
    title: 'Offline JSON Local Persistence',
    code: `using System.IO;
using UnityEngine;

namespace BangladeshBusSim.Save
{
    [System.Serializable]
    public class PlayerProgressData
    {
        public int moneyBdt = 25000;
        public int driverLevel = 1;
        public string selectedBusId = "hino_ak1j";
        public string[] unlockedBusIds = { "hino_ak1j" };
    }

    public static class OfflineSaveSystem
    {
        private static string SavePath => Path.Combine(Application.persistentDataPath, "bd_bus_save.json");

        public static void Save(PlayerProgressData data) => File.WriteAllText(SavePath, JsonUtility.ToJson(data, true));

        public static PlayerProgressData Load() => File.Exists(SavePath) ? JsonUtility.FromJson<PlayerProgressData>(File.ReadAllText(SavePath)) : new PlayerProgressData();
    }
}`,
  },
  {
    path: 'Assets/Scripts/AI/BanglaVoiceCodriver.cs',
    title: 'Voice-Only Co-Driver Road Sensor & Automatic Trigger Controller',
    code: `using UnityEngine;

namespace BangladeshBusSim.AI
{
    [RequireComponent(typeof(CoDriverVoiceAnnouncer))]
    public class BanglaVoiceCodriver : MonoBehaviour
    {
        public Vehicles.BusController bus;
        public LayerMask trafficLayer;
        public LayerMask motorcycleLayer;
        public bool codriverEnabled = true;
        public bool automaticAlerts = true;
        public float speedLimitKmh = 85f;
        public float alertCooldownSec = 8.0f;

        private CoDriverVoiceAnnouncer _announcer;
        private float _lastTrafficAlertTime;
        private float _lastSpeedAlertTime;
        private float _lastMotoAlertTime;

        private void Awake() => _announcer = GetComponent<CoDriverVoiceAnnouncer>();

        private void Update()
        {
            if (!codriverEnabled || !automaticAlerts || bus == null || _announcer == null) return;

            if (bus.speedKmh > speedLimitKmh + 6f && Time.time - _lastSpeedAlertTime >= 14f)
            {
                _lastSpeedAlertTime = Time.time;
                _announcer.TriggerEvent(BusAnnouncementEvent.SpeedWarning);
                return;
            }

            if (Physics.SphereCast(bus.transform.position + Vector3.up, 2.5f, bus.transform.forward, out _, 35f, motorcycleLayer)
                && Time.time - _lastMotoAlertTime >= 15f)
            {
                _lastMotoAlertTime = Time.time;
                _announcer.TriggerEvent(BusAnnouncementEvent.MotorcycleCaution);
                return;
            }

            if (Physics.Raycast(bus.transform.position + Vector3.up, bus.transform.forward, out _, 28f, trafficLayer)
                && bus.speedKmh > 25f && Time.time - _lastTrafficAlertTime >= alertCooldownSec)
            {
                _lastTrafficAlertTime = Time.time;
                _announcer.TriggerEvent(BusAnnouncementEvent.HeavyTraffic);
            }
        }

        private void OnTriggerEnter(Collider other)
        {
            if (!codriverEnabled || _announcer == null) return;
            if (other.CompareTag("RoadsideMarket")) _announcer.TriggerEvent(BusAnnouncementEvent.RoadsideMarket);
            else if (other.CompareTag("NarrowRoad")) _announcer.TriggerEvent(BusAnnouncementEvent.NarrowRoad);
            else if (other.CompareTag("DangerousTurn")) _announcer.TriggerEvent(BusAnnouncementEvent.DangerousTurn);
            else if (other.CompareTag("BusStop")) _announcer.TriggerEvent(BusAnnouncementEvent.NextStopComing);
            else if (other.CompareTag("BusStation")) _announcer.TriggerEvent(BusAnnouncementEvent.ArrivingStation);
            else if (other.CompareTag("ParkingArea")) _announcer.TriggerEvent(BusAnnouncementEvent.ParkingAreaAhead);
            else if (other.CompareTag("TrafficSignal")) _announcer.TriggerEvent(BusAnnouncementEvent.TrafficSignal);
            else if (other.CompareTag("Intersection")) _announcer.TriggerEvent(BusAnnouncementEvent.RoadIntersection);
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/UI/VehicleNameLabel.cs',
    title: '3D World-Space Vehicle Name & Model Billboard Label',
    code: `using UnityEngine;
using TMPro;

namespace BangladeshBusSim.UI
{
    public class VehicleNameLabel : MonoBehaviour
    {
        public string vehicleTitle = "Jetliner SHD 3+";
        public string vehicleModel = "Hino RM280 Touring";
        public float verticalOffset = 4.05f;
        public float maxVisibleDistance = 135f;
        public TMP_Text labelText;

        private Camera _mainCam;

        private void Start()
        {
            _mainCam = Camera.main;
            if (labelText != null) labelText.text = $"{vehicleTitle}\\n<size=70%>{vehicleModel}</size>";
        }

        private void LateUpdate()
        {
            if (_mainCam == null || labelText == null) return;
            float dist = Vector3.Distance(_mainCam.transform.position, transform.position);
            bool visible = dist >= 3.5f && dist <= maxVisibleDistance;
            labelText.gameObject.SetActive(visible);
            if (!visible) return;

            transform.position = transform.parent.position + Vector3.up * verticalOffset;
            transform.rotation = _mainCam.transform.rotation;
            float scale = Mathf.Clamp(dist * 0.024f, 0.58f, 2.35f);
            transform.localScale = Vector3.one * scale;
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Passengers/PassengerStopZone.cs',
    title: 'Bus Stop Waiting Passenger Queue & Door Boarding Zone',
    code: `using System.Collections.Generic;
using UnityEngine;
using BangladeshBusSim.Vehicles;

namespace BangladeshBusSim.Passengers
{
    public class PassengerStopZone : MonoBehaviour
    {
        public string stopName = "Roadside Bus Stand";
        public int farePerPassengerBdt = 180;
        public List<Transform> waitingPassengers = new();
        private float _boardTimer;

        private void OnTriggerStay(Collider other)
        {
            var bus = other.GetComponentInParent<BusController>();
            var paxMgr = other.GetComponentInParent<PassengerManager>();
            if (bus == null || paxMgr == null || !bus.doorsOpen || bus.speedKmh > 1.5f) return;

            _boardTimer += Time.deltaTime;
            if (_boardTimer >= 1.05f && waitingPassengers.Count > 0)
            {
                _boardTimer = 0f;
                var waiting = waitingPassengers[0];
                waitingPassengers.RemoveAt(0);
                if (waiting != null) waiting.gameObject.SetActive(false);
                paxMgr.SellTicketsAndBoard(1, farePerPassengerBdt);
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/World/BusParkingZone.cs',
    title: 'Marked Bus Parking Bay Alignment & Completion System',
    code: `using System;
using UnityEngine;
using BangladeshBusSim.Vehicles;

namespace BangladeshBusSim.World
{
    public class BusParkingZone : MonoBehaviour
    {
        public string bayName = "Terminal Bus Parking Bay";
        public int rewardBdt = 750;
        public bool isCompleted { get; private set; }
        public event Action<string, int> OnParkingCompleted;

        private float _holdTimer;

        private void OnTriggerStay(Collider other)
        {
            if (isCompleted) return;
            var bus = other.GetComponentInParent<BusController>();
            if (bus == null) return;

            float headingDot = Mathf.Abs(Vector3.Dot(bus.transform.forward, transform.forward));
            bool aligned = headingDot > 0.92f && bus.speedKmh < 1.5f;
            if (aligned)
            {
                _holdTimer += Time.deltaTime * (bus.handbrakeActive ? 1.25f : 0.7f);
                if (_holdTimer >= 1.0f)
                {
                    isCompleted = true;
                    OnParkingCompleted?.Invoke(bayName, rewardBdt);
                }
            }
            else
            {
                _holdTimer = 0f;
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/AI/CoDriverVoiceAnnouncer.cs',
    title: 'AudioSource & AudioMixer Voice-Only Non-Overlapping Bus Speaker System',
    code: `using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Audio;

namespace BangladeshBusSim.AI
{
    public enum BusAnnouncementEvent
    {
        WelcomeAboard, FastenSeatbelts, NextStopComing, PleaseWaitBoarding,
        ParkingAreaAhead, ParkingBayReached, ArrivingStation, HeavyTraffic,
        RoadsideMarket, NarrowRoad, DangerousTurn, RoadCondition,
        SpeedWarning, TrafficSignal, RoadIntersection, MotorcycleCaution, ThankYouDrivingSafely
    }

    [System.Serializable]
    public struct VoiceClipEntry
    {
        public BusAnnouncementEvent eventType;
        public AudioClip clip;
        public float minCooldownSec;
    }

    public class CoDriverVoiceAnnouncer : MonoBehaviour
    {
        [Header("Bus Cabin Speaker Audio Routing")]
        public AudioMixer masterMixer;
        public AudioMixerGroup coDriverMixerGroup;
        public AudioSource coDriverAudioSource;
        public AudioClip cabinChimeClip;

        [Range(0f, 1f)] public float coDriverVolume = 0.95f;
        public float naturalPauseSec = 0.65f;
        public List<VoiceClipEntry> voiceClips = new();

        private readonly Queue<AudioClip> _queue = new();
        private readonly Dictionary<BusAnnouncementEvent, float> _lastPlayed = new();
        private bool _isPlayingQueue;

        private void Awake()
        {
            if (coDriverAudioSource != null && coDriverMixerGroup != null)
                coDriverAudioSource.outputAudioMixerGroup = coDriverMixerGroup;
            ApplyVolume(coDriverVolume);
        }

        public void ApplyVolume(float volume01)
        {
            coDriverVolume = Mathf.Clamp01(volume01);
            if (masterMixer != null)
            {
                float dB = coDriverVolume > 0.001f ? Mathf.Log10(coDriverVolume) * 20f : -80f;
                masterMixer.SetFloat("CoDriverVolumeDb", dB);
            }
            if (coDriverAudioSource != null) coDriverAudioSource.volume = coDriverVolume;
        }

        public void TriggerEvent(BusAnnouncementEvent evt)
        {
            foreach (var entry in voiceClips)
            {
                if (entry.eventType != evt || entry.clip == null) continue;
                float cooldown = entry.minCooldownSec > 0f ? entry.minCooldownSec : 12f;
                if (_lastPlayed.TryGetValue(evt, out float prev) && Time.time - prev < cooldown) return;

                _lastPlayed[evt] = Time.time;
                EnqueueClip(entry.clip);
                return;
            }
        }

        public void EnqueueClip(AudioClip clip)
        {
            if (clip == null || _queue.Count >= 4) return;
            _queue.Enqueue(clip);
            if (!_isPlayingQueue) StartCoroutine(PlayQueueRoutine());
        }

        private IEnumerator PlayQueueRoutine()
        {
            _isPlayingQueue = true;
            while (_queue.Count > 0)
            {
                var clip = _queue.Dequeue();
                if (coDriverAudioSource != null && clip != null)
                {
                    if (cabinChimeClip != null)
                    {
                        coDriverAudioSource.PlayOneShot(cabinChimeClip, coDriverVolume * 0.45f);
                        yield return new WaitForSeconds(0.22f);
                    }
                    coDriverAudioSource.clip = clip;
                    coDriverAudioSource.volume = coDriverVolume;
                    coDriverAudioSource.Play();
                    yield return new WaitWhile(() => coDriverAudioSource.isPlaying);
                    yield return new WaitForSeconds(naturalPauseSec);
                }
            }
            _isPlayingQueue = false;
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Vehicles/BusLightingSystem.cs',
    title: 'Engine Startup Lights, DRL, Brake, Reverse & Synchronized Indicator System',
    code: `using System.Collections;
using UnityEngine;
using BangladeshBusSim.Audio;

namespace BangladeshBusSim.Vehicles
{
    public class BusLightingSystem : MonoBehaviour
    {
        [Header("Dependencies")]
        public BusController busController;
        public BusEngine busEngine;
        public AutomaticGearbox gearbox;
        public BusAudioManager audioManager;

        [Header("Headlights & DRLs")]
        public Light leftHeadlightSpot;
        public Light rightHeadlightSpot;
        public Renderer[] headlightRenderers;
        public Renderer[] drlRenderers;
        public Renderer[] dashboardRenderers;

        [Header("Rear Tail, Brake & Reverse Lights")]
        public Renderer[] tailLightRenderers;
        public Renderer[] brakeLightRenderers;
        public Light rearBrakeGlowLight;
        public Renderer[] reverseLightRenderers;
        public Light rearReverseGlowLight;

        [Header("Turn Signals & Hazard")]
        public Renderer[] leftIndicatorRenderers;
        public Renderer[] rightIndicatorRenderers;
        public AudioSource relayAudioSource;
        public AudioClip relayTickClip;
        public AudioClip relayTockClip;

        public bool headlightsOn { get; private set; } = true;
        public bool leftIndicatorOn { get; private set; }
        public bool rightIndicatorOn { get; private set; }
        public bool hazardOn { get; private set; }

        private float _startupProgress = 1f;
        private float _blinkTimer;
        private bool _blinkPhaseOn;
        private bool _prevEngineRunning;
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");

        private void Start()
        {
            _prevEngineRunning = busEngine != null && busEngine.engineRunning;
            if (_prevEngineRunning) StartCoroutine(StartupSequenceRoutine());
        }

        public void ToggleIgnition()
        {
            if (busEngine == null) return;
            busEngine.engineRunning = !busEngine.engineRunning;
            if (busEngine.engineRunning)
            {
                headlightsOn = true;
                audioManager?.PlayEngineStart();
                StartCoroutine(StartupSequenceRoutine());
            }
            else
            {
                _startupProgress = 0f;
                audioManager?.PlayEngineShutdown();
            }
        }

        public void ToggleHeadlights() { if (busEngine != null && busEngine.engineRunning) headlightsOn = !headlightsOn; }
        public void ToggleLeftIndicator() { leftIndicatorOn = !leftIndicatorOn; if (leftIndicatorOn) { rightIndicatorOn = false; hazardOn = false; _blinkTimer = 0f; } }
        public void ToggleRightIndicator() { rightIndicatorOn = !rightIndicatorOn; if (rightIndicatorOn) { leftIndicatorOn = false; hazardOn = false; _blinkTimer = 0f; } }
        public void ToggleHazard() { hazardOn = !hazardOn; if (hazardOn) { leftIndicatorOn = false; rightIndicatorOn = false; _blinkTimer = 0f; } }

        private IEnumerator StartupSequenceRoutine()
        {
            _startupProgress = 0f;
            while (_startupProgress < 1f && busEngine != null && busEngine.engineRunning)
            {
                _startupProgress = Mathf.Min(1f, _startupProgress + Time.deltaTime * 0.92f);
                yield return null;
            }
        }

        public void UpdateLights(float brakeInput, bool isNight)
        {
            bool running = busEngine != null && busEngine.engineRunning;
            if (running && !_prevEngineRunning) StartCoroutine(StartupSequenceRoutine());
            _prevEngineRunning = running;

            float beamFactor = running ? Mathf.Clamp01((_startupProgress - 0.15f) / 0.75f) : 0f;
            float dashFactor = running ? Mathf.Clamp01(_startupProgress / 0.45f) : 0f;

            // Headlights & DRLs
            float spotInt = (running && headlightsOn) ? (isNight ? 5.2f : 3.4f) * beamFactor : 0f;
            if (leftHeadlightSpot) leftHeadlightSpot.intensity = spotInt;
            if (rightHeadlightSpot) rightHeadlightSpot.intensity = spotInt;
            SetEmission(headlightRenderers, new Color(1f, 0.97f, 0.8f), (running && headlightsOn) ? 2.4f * beamFactor : 0f);
            SetEmission(drlRenderers, new Color(0.85f, 0.95f, 1f), running ? 0.8f + 0.7f * dashFactor : 0f);
            SetEmission(dashboardRenderers, Color.white, dashFactor * 1.15f);

            // Tail vs Brake Lights
            bool braking = brakeInput > 0.08f || (busController != null && busController.handbrakeActive);
            SetEmission(tailLightRenderers, new Color(0.9f, 0.1f, 0.1f), running ? (isNight ? 0.7f : 0.4f) : 0.08f);
            SetEmission(brakeLightRenderers, new Color(1f, 0.12f, 0.12f), braking ? 3.4f : (running ? 0.3f : 0.05f));
            if (rearBrakeGlowLight) rearBrakeGlowLight.intensity = braking ? 2.4f : 0f;

            // Reverse White Lights
            bool reversing = running && gearbox != null && gearbox.currentGear == -1;
            SetEmission(reverseLightRenderers, Color.white, reversing ? 3.1f : 0f);
            if (rearReverseGlowLight) rearReverseGlowLight.intensity = reversing ? 2.5f : 0f;

            // Turn Signals + Hazard synchronized with relay audio
            bool anySignal = leftIndicatorOn || rightIndicatorOn || hazardOn;
            bool nextBlink = false;
            if (anySignal)
            {
                _blinkTimer += Time.deltaTime;
                nextBlink = Mathf.FloorToInt(_blinkTimer / 0.4f) % 2 == 0;
                if (nextBlink != _blinkPhaseOn && relayAudioSource != null)
                {
                    var clip = nextBlink ? relayTickClip : relayTockClip;
                    if (clip != null) relayAudioSource.PlayOneShot(clip, 0.55f);
                }
                _blinkPhaseOn = nextBlink;
            }
            else
            {
                _blinkTimer = 0f;
                _blinkPhaseOn = false;
            }

            SetEmission(leftIndicatorRenderers, new Color(1f, 0.62f, 0.05f), ((leftIndicatorOn || hazardOn) && nextBlink) ? 2.8f : 0f);
            SetEmission(rightIndicatorRenderers, new Color(1f, 0.62f, 0.05f), ((rightIndicatorOn || hazardOn) && nextBlink) ? 2.8f : 0f);
        }

        private static void SetEmission(Renderer[] renderers, Color color, float intensity)
        {
            if (renderers == null) return;
            for (int i = 0; i < renderers.Length; i++)
            {
                if (renderers[i] == null) continue;
                var mat = renderers[i].material;
                mat.EnableKeyword("_EMISSION");
                mat.SetColor(EmissionColorId, color * intensity);
            }
        }
    }
}`,
  },
  {
    path: 'Assets/Scripts/Traffic/TrafficVehicleLights.cs',
    title: 'AI Traffic Bus, Car & Motorcycle Functional Brake Light Controller',
    code: `using UnityEngine;

namespace BangladeshBusSim.Traffic
{
    public class TrafficVehicleLights : MonoBehaviour
    {
        public Renderer[] brakeLightRenderers;
        public float brakingDecelThresholdMs2 = -0.45f;

        private float _prevSpeedMs;
        private MaterialPropertyBlock _mpb;
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");

        private void Awake() => _mpb = new MaterialPropertyBlock();

        public void UpdateBrakeState(float currentSpeedMs, float dt)
        {
            float accel = (currentSpeedMs - _prevSpeedMs) / Mathf.Max(0.001f, dt);
            _prevSpeedMs = currentSpeedMs;
            bool braking = accel < brakingDecelThresholdMs2 || currentSpeedMs < 1.6f;
            float intensity = braking ? 2.85f : 0.36f;

            if (brakeLightRenderers == null) return;
            for (int i = 0; i < brakeLightRenderers.Length; i++)
            {
                var r = brakeLightRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_mpb);
                _mpb.SetColor(EmissionColorId, new Color(1f, 0.12f, 0.12f) * intensity);
                r.SetPropertyBlock(_mpb);
            }
        }
    }
}`,
  },
];
