/**
 * Future route adapter contract:
 * route({origin, destination, departAt, modes, constraints}) returns
 * computed | no_route | unavailable | error, plus legs, calculation_id,
 * feed/network version, schedule/realtime basis, freshness and warnings.
 * A future combined planner consumes this contract; it cannot create legs itself.
 */
export const unavailableRoutePlanner = Object.freeze({
  async route() {
    return { status: 'unavailable', legs: [], reason: 'Walking and transit routing are a later milestone. Travel feasibility has not been calculated.' };
  },
});
