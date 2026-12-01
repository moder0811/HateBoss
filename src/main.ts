import Phaser from 'phaser';
import './style.css';
import { BattleScene } from './scenes/BattleScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'gameContainer',
  width: 1280,
  height: 720,
  backgroundColor: '#09090b',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BattleScene],
};

new Phaser.Game(config);
