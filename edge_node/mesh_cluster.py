"""
Phase 2 - BLE Mesh & Cluster Simulation
Simulates the autonomous self-healing nature and routing inside the simulated mesh network.
"""
import random

class MeshNode:
    def __init__(self, node_id: str, battery: float = 1.0, location: tuple = (0, 0)):
        self.node_id = node_id
        self.battery = battery
        self.location = location
        self.is_cluster_head = False
        self.uplink_quality = random.uniform(0.7, 1.0)
        self.is_active = True

class MeshCluster:
    def __init__(self, cluster_id: str):
        self.cluster_id = cluster_id
        self.nodes = {}
        self.cluster_head_id = None
        
    def add_node(self, node: MeshNode):
        """Register a node into the mesh topology."""
        self.nodes[node.node_id] = node
        
    def elect_cluster_head(self):
        """
        Elects the node with the highest battery power and best theoretical uplink 
        as the cluster head (CH) to conserve energy across the entire mesh.
        """
        best_score = -1.0
        best_node = None
        
        for n_id, node in self.nodes.items():
            if not node.is_active:
                continue
                
            # Score factors in battery level and a random uplink simulation
            score = (node.battery * 0.7) + (node.uplink_quality * 0.3)
            
            if score > best_score:
                best_score = score
                best_node = node
                
        if best_node:
            # Demote old CH
            if self.cluster_head_id and self.cluster_head_id in self.nodes:
                self.nodes[self.cluster_head_id].is_cluster_head = False
            
            # Promote new CH
            best_node.is_cluster_head = True
            self.cluster_head_id = best_node.node_id
            print(f"[CLUSTER {self.cluster_id}] Elected new CH: {self.cluster_head_id} (Score: {best_score:.2f})")
            
        return self.cluster_head_id

    def simulate_battery_drain(self):
        """
        Drain battery slightly simulating operating consumption and transmission.
        Cluster Head drains faster due to satellite radio power requirements.
        """
        for n_id, node in self.nodes.items():
            if not node.is_active:
                continue
                
            base_drain = 0.001
            # The CH drains 5x faster due to satellite uplink
            drain_multiplier = 5.0 if node.is_cluster_head else 1.0
            
            node.battery -= (base_drain * drain_multiplier)
            
            if node.battery <= 0:
                node.battery = 0
                node.is_active = False
                node.is_cluster_head = False
                print(f"[CLUSTER {self.cluster_id}] Node {n_id} battery depleted. Node offline.")
                
        # Trigger re-election if current CH is dead
        if self.cluster_head_id and not self.nodes[self.cluster_head_id].is_active:
            print(f"[CLUSTER {self.cluster_id}] CH down! Re-electing...")
            self.elect_cluster_head()

    def get_active_node_coordinates(self) -> dict:
        """Returns a dict mapping node IDs to their spatial coordinates."""
        return {n_id: n.location for n_id, n in self.nodes.items() if n.is_active}

if __name__ == "__main__":
    cluster = MeshCluster("sector-7g")
    cluster.add_node(MeshNode("n1", 0.9, (0,0)))
    cluster.add_node(MeshNode("n2", 0.95, (10,0)))
    cluster.add_node(MeshNode("n3", 0.4, (0,10)))
    
    cluster.elect_cluster_head()
    cluster.simulate_battery_drain()
