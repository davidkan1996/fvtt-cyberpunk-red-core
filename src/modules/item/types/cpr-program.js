import CPRItem from "../cpr-item.js";

/**
 * Extend the base CPRItem object with things specific to Programs.
 * @extends {CPRItem}
 */
export default class CPRProgramItem extends CPRItem {
  /**
   * Program Code
   *
   * The methods below apply to the CPRItem.type = "program"
   */

  /**
   * Whether the program is unusable because it has no REZ remaining.
   *
   * This value is derived at runtime and is not persisted in the Item data.
   *
   * @returns {boolean}
   */
  get isDisabled() {
    return Number(this.system.rez.value) <= 0;
  }

  /**
   * Sets a program to rezzed.
   *
   * @public
   */
  async setRezzed(instanceId = null) {
    if (instanceId) {
      await this.setFlag(game.system.id, "rezInstanceId", instanceId);
    }
    await this.update({ "system.isRezzed": true });
  }

  /**
   * Sets a program to uninstalled.
   *
   * @public
   */
  unsetRezzed() {
    this.system.isRezzed = false;
  }
}
