import type {
  MergeBiomeId,
  MergeBiomeTheme,
  MergeLevelDefinition,
  MergeMission,
  MergePieceType,
} from '../types/merge';
import { MERGE_PIECE_NAMES } from '../engine/chessMergeEngine';

export const MERGE_BIOMES: MergeBiomeTheme[] = [
  {
    id: 'emerald-woods',
    order: 1,
    name: 'Khu Rừng Xanh',
    subtitle: 'Chặng 1 · Con Đường Ngọc Bích',
    levelRange: [1, 20],
    bannerUrl: '/src/assets/images/world_green_kingdom_1796131283322.jpg',
    bgGradient: 'from-[#071f17] via-[#0b2a1e] to-[#081712]',
    roadColor: '#34d399',
    roadGlow: 'rgba(16, 185, 129, 0.4)',
    accentHex: '#34d399',
    nodeRingClass: 'border-emerald-400/60',
    cardBorderClass: 'border-emerald-500/35',
  },
  {
    id: 'frost-peaks',
    order: 2,
    name: 'Đỉnh Băng Tuyết',
    subtitle: 'Chặng 2 · Thung Lũng Pha Lê',
    levelRange: [21, 40],
    bannerUrl: '/src/assets/images/frozen_castle_map_bg_1796221739572.jpg',
    bgGradient: 'from-[#07192b] via-[#0c2640] to-[#061321]',
    roadColor: '#38bdf8',
    roadGlow: 'rgba(56, 189, 248, 0.45)',
    accentHex: '#38bdf8',
    nodeRingClass: 'border-cyan-400/60',
    cardBorderClass: 'border-cyan-500/35',
  },
  {
    id: 'golden-desert',
    order: 3,
    name: 'Sa Mạc Hoàng Kim',
    subtitle: 'Chặng 3 · Đền Đài Cổ Đại',
    levelRange: [41, 60],
    bannerUrl: '/src/assets/images/world_lost_desert_1796131283614.jpg',
    bgGradient: 'from-[#271808] via-[#34200c] to-[#1a1005]',
    roadColor: '#f59e0b',
    roadGlow: 'rgba(245, 158, 11, 0.42)',
    accentHex: '#fbbf24',
    nodeRingClass: 'border-amber-400/60',
    cardBorderClass: 'border-amber-500/35',
  },
  {
    id: 'shadow-citadel',
    order: 4,
    name: 'Thành Trì Bóng Tối',
    subtitle: 'Chặng 4 · Pháo Đài Hắc Ám',
    levelRange: [61, 80],
    bannerUrl: '/src/assets/images/world_shadow_realm_1796131284314.jpg',
    bgGradient: 'from-[#1b0c2e] via-[#25113d] to-[#11081d]',
    roadColor: '#a855f7',
    roadGlow: 'rgba(168, 85, 247, 0.42)',
    accentHex: '#c084fc',
    nodeRingClass: 'border-purple-400/60',
    cardBorderClass: 'border-purple-500/35',
  },
];

export function getMergeBiomeForLevel(levelId: number): MergeBiomeTheme {
  return (
    MERGE_BIOMES.find(
      (b) => levelId >= b.levelRange[0] && levelId <= b.levelRange[1]
    ) ?? MERGE_BIOMES[0]
  );
}

export function getMergeBiomeById(id: MergeBiomeId): MergeBiomeTheme {
  return MERGE_BIOMES.find((b) => b.id === id) ?? MERGE_BIOMES[0];
}

function collectMission(id: string, pieceType: MergePieceType, target: number): MergeMission {
  return {
    id,
    type: 'collect',
    pieceType,
    target,
    label: `Thu thập ${target} ${MERGE_PIECE_NAMES[pieceType]}`,
  };
}

function scoreMission(id: string, target: number): MergeMission {
  return {
    id,
    type: 'score',
    target,
    label: `Đạt ${target.toLocaleString('vi-VN')} điểm`,
  };
}

function upgradeMission(id: string, target: number): MergeMission {
  return {
    id,
    type: 'upgrade',
    target,
    label: `Tạo ${target} quân nâng cấp`,
  };
}

function match5Mission(id: string, target: number): MergeMission {
  return {
    id,
    type: 'match5',
    target,
    label: `Kích hoạt ${target} kỹ năng ghép 5`,
  };
}

const TUTORIAL_TIPS: Record<number, string> = {
  1: 'Hoán đổi 2 quân cạnh nhau theo hàng ngang hoặc dọc để ghép từ 3 quân giống nhau trở lên.',
  2: 'Ghép 4 quân giống nhau để xóa nhóm quân và rèn ra 1 quân nâng cấp tại ô bạn vừa di chuyển đến!',
  3: 'Hoàn thành tất cả nhiệm vụ trong vòng 25 lượt để qua màn. Đạt điểm cao hơn để mở khóa 2–3 sao.',
  4: 'Ghép 5 Mã, Xe, Tượng, Hậu hoặc Vua sẽ kích hoạt kỹ năng quét bàn cờ cực mạnh!',
  5: 'Ghép 5 Tốt sẽ tính 50 điểm và triệu hồi 1 Vua ngay tại ô đích (không kích hoạt quét).',
};

const BIOME_STAGE_NAMES: Record<MergeBiomeId, string[]> = {
  'emerald-woods': [
    'Khởi Hành Rừng Ngọc',
    'Lối Mòn Cổ Thụ',
    'Suối Bạc Reo Vui',
    'Thung Lũng Tốt Trắng',
    'Cầu Gỗ Rêu Phong',
    'Đồi Hoa Chuông',
    'Gốc Sồi Ngàn Năm',
    'Bãi Đá Phép Thuật',
    'Ngã Ba Chiến Lược',
    'Cổng Thành Lục Bảo',
    'Đoàn Kỵ Sĩ Xanh',
    'Tháp Canh Rừng Sâu',
    'Hồ Gương Tĩnh Lặng',
    'Lò Rèn Thảo Nguyên',
    'Vườn Nho Ánh Sáng',
    'Hành Lang Bạch Dương',
    'Pháo Đài Đá Xanh',
    'Trạm Gác Hoàng Hôn',
    'Đền Thờ Rừng Thiêng',
    'Vương Miện Lục Bảo',
  ],
  'frost-peaks': [
    'Cửa Ngõ Băng Giá',
    'Cầu Tuyết Trắng',
    'Hang Pha Lê Xanh',
    'Dốc Gió Lạnh',
    'Sân Băng Gương',
    'Tháp Sương Mù',
    'Hồ Đóng Băng',
    'Lối Mòn Bạch Tuyết',
    'Cột Băng Cực Quang',
    'Pháo Đài Tuyết Phủ',
    'Bão Tuyết Mùa Đông',
    'Mỏ Đá Lam Ngọc',
    'Cổng Băng Vĩnh Cửu',
    'Đỉnh Núi Bạc',
    'Tường Thành Băng Nứt',
    'Sảnh Cực Quang',
    'Khe Nứt Hàn Băng',
    'Thánh Điện Tuyết',
    'Bậc Thang Pha Lê',
    'Đỉnh Hoàng Đế Băng',
  ],
  'golden-desert': [
    'Cồn Cát Bình Minh',
    'Ốc Đảo Lục Bảo',
    'Đền Thần Mặt Trời',
    'Lối Đi Cát Vàng',
    'Cột Đá Huyền Bí',
    'Hẻm Núi Đỏ',
    'Chợ Đêm Sa Mạc',
    'Tháp Đồng Hồ Cát',
    'Mê Cung Sa Thạch',
    'Kim Tự Tháp Cổ',
    'Dòng Sông Khô Cạn',
    'Kho Báu Pharaon',
    'Bão Cát Rực Lửa',
    'Lăng Mộ Hoàng Gia',
    'Ngai Vàng Hoang Mạc',
    'Đài Quan Sát Sao',
    'Cánh Cổng Nắng Chói',
    'Đền Thờ Nhân Sư',
    'Thánh Địa Hoàng Kim',
    'Vương Quốc Mặt Trời',
  ],
  'shadow-citadel': [
    'Rừng Đá Hắc Ám',
    'Cầu Treo Bóng Đêm',
    'Cổng Thành Đá Đen',
    'Tháp Chuông Tĩnh Mịch',
    'Hành Lang Ánh Tím',
    'Vực Thẳm Khói Sương',
    'Bức Tường Bóng Ma',
    'Lò Rèn Hắc Kim',
    'Sân Đấu Huyền Ảo',
    'Thánh Đường Tím',
    'Đoàn Quân Bóng Tối',
    'Pháo Đài Đêm Thâu',
    'Ảo Ảnh Vương Quyền',
    'Đỉnh Tháp Nguyệt Thực',
    'Kho Tàng Cổ Ngữ',
    'Cung Điện Đen Tối',
    'Đấu Trường Bất Diệt',
    'Cổng Vua Bóng Đêm',
    'Tử Cấm Thành Hắc Ám',
    'Ngai Vàng Tối Thượng',
  ],
};

function generateMissionsForLevel(levelId: number): {
  missions: MergeMission[];
  starThresholds: [number, number, number];
} {
  // Calibrated progression across 80 levels (25 moves each) verified via simulation
  const tier = Math.floor((levelId - 1) / 20); // 0..3
  const stageInBiome = ((levelId - 1) % 20) + 1; // 1..20

  const round50 = (n: number) => Math.round(n / 50) * 50;

  // Star thresholds scale smoothly from approachable early stages to master combo targets
  const s1 = round50(900 + levelId * 65);
  const s2 = round50(1800 + levelId * 95);
  const s3 = round50(3000 + levelId * 120);

  // Score mission targets stay comfortably reachable within 25 moves
  const scoreMissionTarget = round50(1300 + levelId * 60);

  // Early onboarding levels (1..5) teach core mechanics smoothly
  if (levelId === 1) {
    return {
      missions: [collectMission('m1', 'p', 12)],
      starThresholds: [800, 1800, 3200],
    };
  }
  if (levelId === 2) {
    return {
      missions: [
        collectMission('m1', 'n', 12),
        upgradeMission('m2', 1),
      ],
      starThresholds: [1000, 2200, 3800],
    };
  }
  if (levelId === 3) {
    return {
      missions: [
        collectMission('m1', 'p', 14),
        collectMission('m2', 'r', 12),
      ],
      starThresholds: [1100, 2400, 4000],
    };
  }
  if (levelId === 4) {
    return {
      missions: [
        scoreMission('m1', 1600),
        upgradeMission('m2', 2),
      ],
      starThresholds: [1600, 2800, 4500],
    };
  }
  if (levelId === 5) {
    return {
      missions: [
        collectMission('m1', 'q', 12),
        collectMission('m2', 'k', 10),
        upgradeMission('m3', 2),
      ],
      starThresholds: [1700, 3100, 5000],
    };
  }

  const primaryPieces: MergePieceType[] = ['p', 'n', 'r', 'b', 'q', 'k'];
  const pA = primaryPieces[(levelId * 3) % 6];
  const pB = primaryPieces[(levelId * 3 + 2) % 6];

  const collectTargetA = Math.min(26, 12 + tier * 3 + Math.floor(stageInBiome * 0.35));
  const collectTargetB = Math.min(24, 10 + tier * 3 + Math.floor(stageInBiome * 0.3));
  const upgradeTarget = Math.min(5, 2 + Math.floor((levelId - 1) / 22));

  const pattern = levelId % 6;
  let missions: MergeMission[];

  if (pattern === 0) {
    if (stageInBiome === 10 || stageInBiome === 20) {
      missions = [
        collectMission('m1', 'q', Math.min(22, 13 + tier * 2)),
        collectMission('m2', 'k', Math.min(20, 11 + tier * 2)),
        upgradeMission('m3', Math.min(5, 2 + tier)),
      ];
    } else {
      missions = [
        collectMission('m1', pA, collectTargetA),
        collectMission('m2', pB, collectTargetB),
      ];
    }
  } else if (pattern === 1) {
    missions = [
      collectMission('m1', pA, collectTargetA),
      upgradeMission('m2', upgradeTarget),
    ];
  } else if (pattern === 2) {
    missions = [
      scoreMission('m1', scoreMissionTarget),
      collectMission('m2', pB, Math.max(11, collectTargetB - 2)),
    ];
  } else if (pattern === 3) {
    missions = [
      collectMission('m1', pA, collectTargetA),
      collectMission('m2', pB, collectTargetB),
      upgradeMission('m3', Math.max(2, upgradeTarget - 1)),
    ];
  } else if (pattern === 4) {
    if (levelId >= 10 && levelId % 12 === 10) {
      // Tactical Match-5 challenge levels (1 skill activation + piece collection)
      missions = [
        match5Mission('m1', 1),
        collectMission('m2', pA, Math.max(12, collectTargetA - 2)),
      ];
    } else {
      missions = [
        collectMission('m1', pA, collectTargetA),
        scoreMission('m2', scoreMissionTarget),
      ];
    }
  } else {
    missions = [
      scoreMission('m1', scoreMissionTarget),
      upgradeMission('m2', upgradeTarget),
      collectMission('m3', pB, Math.max(10, collectTargetB - 2)),
    ];
  }

  return {
    missions,
    starThresholds: [s1, s2, s3],
  };
}

export const MERGE_LEVELS: MergeLevelDefinition[] = Array.from(
  { length: 80 },
  (_, idx) => {
    const id = idx + 1;
    const biome = getMergeBiomeForLevel(id);
    const stageIdx = (id - 1) % 20;
    const name = BIOME_STAGE_NAMES[biome.id][stageIdx] ?? `Màn ${id}`;
    const { missions, starThresholds } = generateMissionsForLevel(id);

    return {
      id,
      biomeId: biome.id,
      name,
      maxMoves: 25,
      missions,
      starThresholds,
      tutorialTip: TUTORIAL_TIPS[id],
    };
  }
);

export function getMergeLevelById(levelId: number): MergeLevelDefinition | undefined {
  return MERGE_LEVELS.find((l) => l.id === levelId);
}
